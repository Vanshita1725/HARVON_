const User = require('../models/User');
const Order = require('../models/Order');
const Product = require('../models/Product');
const Payment = require('../models/Payment');
const Category = require('../models/Category');

// Get dashboard stats
exports.getStats = async (req, res) => {
  try {
    // Get counts
    const [totalUsers, totalOrders, totalProducts, totalCategories] = await Promise.all([
      User.countDocuments({}),
      Order.countDocuments({}),
      Product.countDocuments({}),
      Category.countDocuments({})
    ]);

    // Get recent orders count (last 30 days)
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const recentOrders = await Order.countDocuments({
      createdAt: { $gte: thirtyDaysAgo }
    });

    // Get total sales (completed orders)
    const totalSalesResult = await Order.aggregate([
      {
        $match: {
          orderStatus: { $in: ['DELIVERED', 'COMPLETED'] }
        }
      },
      {
        $group: {
          _id: null,
          total: { $sum: '$totalPrice' },
          count: { $sum: 1 }
        }
      }
    ]);

    const totalSales = totalSalesResult.length > 0 ? totalSalesResult[0].total : 0;
    const completedOrders = totalSalesResult.length > 0 ? totalSalesResult[0].count : 0;

    // Get monthly sales for the last 12 months
    const monthlySales = await Order.aggregate([
      {
        $match: {
          orderStatus: { $in: ['DELIVERED', 'COMPLETED'] },
          createdAt: { $gte: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000) }
        }
      },
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' }
          },
          total: { $sum: '$totalPrice' },
          count: { $sum: 1 }
        }
      },
      {
        $sort: { '_id.year': 1, '_id.month': 1 }
      }
    ]);

    // Get order status distribution
    const orderStatusStats = await Order.aggregate([
      {
        $group: {
          _id: '$orderStatus',
          count: { $sum: 1 }
        }
      }
    ]);

    // Get payment method distribution
    const paymentMethodStats = await Order.aggregate([
      {
        $group: {
          _id: '$paymentMethod',
          count: { $sum: 1 }
        }
      }
    ]);

    res.status(200).json({
      overview: {
        totalUsers,
        totalOrders,
        totalProducts,
        totalCategories,
        totalSales,
        completedOrders,
        recentOrders
      },
      monthlySales,
      orderStatusStats,
      paymentMethodStats
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Get sales report
exports.getSalesReport = async (req, res) => {
  try {
    const { startDate, endDate, groupBy = 'daily' } = req.query;

    let matchCondition = {
      orderStatus: { $in: ['DELIVERED', 'COMPLETED'] }
    };

    if (startDate && endDate) {
      matchCondition.createdAt = {
        $gte: new Date(startDate),
        $lte: new Date(endDate)
      };
    }

    let groupByFormat;
    switch (groupBy) {
      case 'monthly':
        groupByFormat = {
          year: { $year: '$createdAt' },
          month: { $month: '$createdAt' }
        };
        break;
      case 'weekly':
        groupByFormat = {
          year: { $year: '$createdAt' },
          week: { $week: '$createdAt' }
        };
        break;
      default: // daily
        groupByFormat = {
          year: { $year: '$createdAt' },
          month: { $month: '$createdAt' },
          day: { $dayOfMonth: '$createdAt' }
        };
    }

    const salesReport = await Order.aggregate([
      { $match: matchCondition },
      {
        $group: {
          _id: groupByFormat,
          totalSales: { $sum: '$totalPrice' },
          totalOrders: { $sum: 1 },
          averageOrderValue: { $avg: '$totalPrice' }
        }
      },
      { $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1 } }
    ]);

    // Get top selling products
    const topProducts = await Order.aggregate([
      { $match: matchCondition },
      { $unwind: '$orderItems' },
      {
        $group: {
          _id: '$orderItems.product',
          totalSold: { $sum: '$orderItems.quantity' },
          totalRevenue: { $sum: { $multiply: ['$orderItems.price', '$orderItems.quantity'] } }
        }
      },
      { $sort: { totalSold: -1 } },
      { $limit: 10 },
      {
        $lookup: {
          from: 'products',
          localField: '_id',
          foreignField: '_id',
          as: 'product'
        }
      },
      { $unwind: '$product' },
      {
        $project: {
          _id: 0,
          productId: '$_id',
          name: '$product.name',
          totalSold: 1,
          totalRevenue: 1
        }
      }
    ]);

    res.status(200).json({
      salesReport,
      topProducts,
      summary: {
        totalRevenue: salesReport.reduce((sum, item) => sum + item.totalSales, 0),
        totalOrders: salesReport.reduce((sum, item) => sum + item.totalOrders, 0),
        averageOrderValue: salesReport.length > 0 ?
          salesReport.reduce((sum, item) => sum + item.averageOrderValue, 0) / salesReport.length : 0
      }
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Get products count with details
exports.getProductsCount = async (req, res) => {
  try {
    const totalProducts = await Product.countDocuments({});
    const activeProducts = await Product.countDocuments({ isActive: true });
    const inactiveProducts = await Product.countDocuments({ isActive: false });

    // Products by category
    const productsByCategory = await Product.aggregate([
      {
        $match: { isActive: true }
      },
      {
        $group: {
          _id: '$category',
          count: { $sum: 1 }
        }
      },
      {
        $lookup: {
          from: 'categories',
          localField: '_id',
          foreignField: '_id',
          as: 'category'
        }
      },
      {
        $unwind: '$category'
      },
      {
        $project: {
          _id: 0,
          categoryId: '$_id',
          categoryName: '$category.name',
          count: 1
        }
      },
      {
        $sort: { count: -1 }
      }
    ]);

    // Low stock products (less than 10)
    const lowStockProducts = await Product.find({
      isActive: true,
      totalStock: { $lt: 10, $gt: 0 }
    }).select('name totalStock').limit(10);

    // Out of stock products
    const outOfStockProducts = await Product.countDocuments({
      isActive: true,
      totalStock: 0
    });

    res.status(200).json({
      total: totalProducts,
      active: activeProducts,
      inactive: inactiveProducts,
      outOfStock: outOfStockProducts,
      productsByCategory,
      lowStockProducts
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Get orders count with details
exports.getOrdersCount = async (req, res) => {
  try {
    const totalOrders = await Order.countDocuments({});
    const pendingOrders = await Order.countDocuments({ orderStatus: 'PLACED' });
    const confirmedOrders = await Order.countDocuments({ orderStatus: 'CONFIRMED' });
    const shippedOrders = await Order.countDocuments({ orderStatus: 'SHIPPED' });
    const deliveredOrders = await Order.countDocuments({ orderStatus: 'DELIVERED' });
    const cancelledOrders = await Order.countDocuments({ orderStatus: 'CANCELLED' });

    // Recent orders (last 7 days)
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const recentOrders = await Order.find({
      createdAt: { $gte: sevenDaysAgo }
    })
      .populate('user', 'name email')
      .select('orderStatus totalPrice createdAt')
      .sort({ createdAt: -1 })
      .limit(10);

    // Orders by payment method
    const ordersByPaymentMethod = await Order.aggregate([
      {
        $group: {
          _id: '$paymentMethod',
          count: { $sum: 1 },
          totalValue: { $sum: '$totalPrice' }
        }
      }
    ]);

    res.status(200).json({
      total: totalOrders,
      byStatus: {
        pending: pendingOrders,
        confirmed: confirmedOrders,
        shipped: shippedOrders,
        delivered: deliveredOrders,
        cancelled: cancelledOrders
      },
      recentOrders,
      ordersByPaymentMethod
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Get users count with details
exports.getUsersCount = async (req, res) => {
  try {
    const totalUsers = await User.countDocuments({});
    const activeUsers = await User.countDocuments({ isActive: true });
    const inactiveUsers = await User.countDocuments({ isActive: false });
    const adminUsers = await User.countDocuments({ role: 'admin' });

    // New users in last 30 days
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const newUsers = await User.countDocuments({
      createdAt: { $gte: thirtyDaysAgo }
    });

    // Recent users
    const recentUsers = await User.find({})
      .select('name email phoneNumber createdAt isActive')
      .sort({ createdAt: -1 })
      .limit(10);

    // Users by role
    const usersByRole = await User.aggregate([
      {
        $group: {
          _id: '$role',
          count: { $sum: 1 }
        }
      }
    ]);

    res.status(200).json({
      total: totalUsers,
      active: activeUsers,
      inactive: inactiveUsers,
      admin: adminUsers,
      newUsers,
      recentUsers,
      usersByRole
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};