/**
 * 资产归集定时任务路由
 * 定义资产归集和转账相关的API路由
 */

import { Router } from 'express';
import { AssetSchedulerController } from '../controllers/asset-scheduler';
import { authMiddleware } from '../middleware/auth';
import { adminAuthMiddleware } from '../middleware/admin-auth';
import { validateRequest } from '../middleware/validation';
import { body, param, query } from 'express-validator';

const router = Router();
const assetSchedulerController = new AssetSchedulerController();

// 应用认证中间件
router.use(authMiddleware);

/**
 * 定时任务管理路由（需要管理员权限）
 */

// 启动定时任务调度器
router.post('/scheduler/start', 
  adminAuthMiddleware,
  [
    body('collectionInterval')
      .optional()
      .isString()
      .withMessage('归集间隔必须是有效的cron表达式'),
    body('transferInterval')
      .optional()
      .isString()
      .withMessage('转账间隔必须是有效的cron表达式'),
    body('minCollectionAmount')
      .optional()
      .isNumeric()
      .withMessage('最小归集金额必须是数字'),
    body('maxConcurrentTasks')
      .optional()
      .isInt({ min: 1, max: 20 })
      .withMessage('最大并发任务数必须在1-20之间'),
    body('retryAttempts')
      .optional()
      .isInt({ min: 0, max: 10 })
      .withMessage('重试次数必须在0-10之间'),
    body('retryDelay')
      .optional()
      .isInt({ min: 1000 })
      .withMessage('重试延迟必须大于1000毫秒')
  ],
  validateRequest,
  assetSchedulerController.startScheduler.bind(assetSchedulerController)
);

// 停止定时任务调度器
router.post('/scheduler/stop',
  adminAuthMiddleware,
  assetSchedulerController.stopScheduler.bind(assetSchedulerController)
);

// 获取调度器状态
router.get('/scheduler/status',
  adminAuthMiddleware,
  assetSchedulerController.getSchedulerStatus.bind(assetSchedulerController)
);

/**
 * 手动执行操作路由
 */

// 手动执行资产归集
router.post('/enterprises/:enterpriseId/collection/execute',
  [
    param('enterpriseId')
      .isUUID()
      .withMessage('企业ID必须是有效的UUID'),
    body('minAmount')
      .optional()
      .isNumeric()
      .withMessage('最小金额必须是数字'),
    body('chainIds')
      .optional()
      .isArray()
      .withMessage('链ID列表必须是数组'),
    body('chainIds.*')
      .optional()
      .isInt()
      .withMessage('链ID必须是整数')
  ],
  validateRequest,
  assetSchedulerController.executeManualCollection.bind(assetSchedulerController)
);

// 手动执行ZKPay转账
router.post('/enterprises/:enterpriseId/transfer/execute',
  [
    param('enterpriseId')
      .isUUID()
      .withMessage('企业ID必须是有效的UUID')
  ],
  validateRequest,
  assetSchedulerController.executeManualTransfer.bind(assetSchedulerController)
);

/**
 * 企业配置管理路由
 */

// 获取企业配置
router.get('/enterprises/:enterpriseId/config',
  [
    param('enterpriseId')
      .isUUID()
      .withMessage('企业ID必须是有效的UUID')
  ],
  validateRequest,
  assetSchedulerController.getEnterpriseConfig.bind(assetSchedulerController)
);

// 更新企业配置
router.put('/enterprises/:enterpriseId/config',
  [
    param('enterpriseId')
      .isUUID()
      .withMessage('企业ID必须是有效的UUID'),
    body('collectionConfig')
      .optional()
      .isObject()
      .withMessage('归集配置必须是对象'),
    body('collectionConfig.collectionEnabled')
      .optional()
      .isBoolean()
      .withMessage('归集启用状态必须是布尔值'),
    body('collectionConfig.minCollectionThreshold')
      .optional()
      .isObject()
      .withMessage('最小归集阈值必须是对象'),
    body('collectionConfig.gasLimitMultiplier')
      .optional()
      .isFloat({ min: 1.0, max: 5.0 })
      .withMessage('Gas限制倍数必须在1.0-5.0之间'),
    body('collectionConfig.maxGasPrice')
      .optional()
      .isNumeric()
      .withMessage('最大Gas价格必须是数字'),
    body('collectionConfig.whitelistedChains')
      .optional()
      .isArray()
      .withMessage('白名单链必须是数组'),
    body('collectionConfig.whitelistedChains.*')
      .optional()
      .isInt()
      .withMessage('链ID必须是整数'),
    body('collectionConfig.collectionPriority')
      .optional()
      .isIn(['balance_desc', 'balance_asc', 'gas_optimal'])
      .withMessage('归集优先级必须是有效值'),
    body('transferConfig')
      .optional()
      .isObject()
      .withMessage('转账配置必须是对象'),
    body('transferConfig.enabled')
      .optional()
      .isBoolean()
      .withMessage('转账启用状态必须是布尔值'),
    body('transferConfig.recipientAddress')
      .optional()
      .matches(/^0x[a-fA-F0-9]{40}$/)
      .withMessage('收款地址必须是有效的以太坊地址'),
    body('transferConfig.transferThreshold')
      .optional()
      .isObject()
      .withMessage('转账阈值必须是对象'),
    body('transferConfig.zkPayEnabled')
      .optional()
      .isBoolean()
      .withMessage('ZKPay启用状态必须是布尔值'),
    body('transferConfig.autoTransferEnabled')
      .optional()
      .isBoolean()
      .withMessage('自动转账启用状态必须是布尔值')
  ],
  validateRequest,
  assetSchedulerController.updateEnterpriseConfig.bind(assetSchedulerController)
);

/**
 * 历史记录查询路由
 */

// 获取归集历史记录
router.get('/enterprises/:enterpriseId/collection/history',
  [
    param('enterpriseId')
      .isUUID()
      .withMessage('企业ID必须是有效的UUID'),
    query('page')
      .optional()
      .isInt({ min: 1 })
      .withMessage('页码必须是大于0的整数'),
    query('size')
      .optional()
      .isInt({ min: 1, max: 100 })
      .withMessage('页面大小必须在1-100之间'),
    query('startDate')
      .optional()
      .isISO8601()
      .withMessage('开始日期必须是有效的ISO8601格式'),
    query('endDate')
      .optional()
      .isISO8601()
      .withMessage('结束日期必须是有效的ISO8601格式')
  ],
  validateRequest,
  assetSchedulerController.getCollectionHistory.bind(assetSchedulerController)
);

// 获取转账历史记录
router.get('/enterprises/:enterpriseId/transfer/history',
  [
    param('enterpriseId')
      .isUUID()
      .withMessage('企业ID必须是有效的UUID'),
    query('page')
      .optional()
      .isInt({ min: 1 })
      .withMessage('页码必须是大于0的整数'),
    query('size')
      .optional()
      .isInt({ min: 1, max: 100 })
      .withMessage('页面大小必须在1-100之间'),
    query('status')
      .optional()
      .isIn(['pending', 'committed', 'completed', 'failed'])
      .withMessage('状态必须是有效值'),
    query('startDate')
      .optional()
      .isISO8601()
      .withMessage('开始日期必须是有效的ISO8601格式'),
    query('endDate')
      .optional()
      .isISO8601()
      .withMessage('结束日期必须是有效的ISO8601格式')
  ],
  validateRequest,
  assetSchedulerController.getTransferHistory.bind(assetSchedulerController)
);

/**
 * 统计信息路由
 */

// 获取归集统计信息
router.get('/statistics/collection',
  adminAuthMiddleware,
  async (req, res) => {
    try {
      // TODO: 实现归集统计信息
      const stats = {
        totalCollections: 0,
        totalAmountCollected: '0',
        activeEnterprises: 0,
        averageCollectionTime: 0,
        successRate: 0
      };

      res.json({
        success: true,
        data: stats
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: '获取归集统计信息失败',
        error: error instanceof Error ? error.message : String(error)
      });
    }
  }
);

// 获取转账统计信息
router.get('/statistics/transfer',
  adminAuthMiddleware,
  async (req, res) => {
    try {
      // TODO: 实现转账统计信息
      const stats = {
        totalTransfers: 0,
        totalAmountTransferred: '0',
        zkPayTransfers: 0,
        averageTransferTime: 0,
        successRate: 0
      };

      res.json({
        success: true,
        data: stats
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: '获取转账统计信息失败',
        error: error instanceof Error ? error.message : String(error)
      });
    }
  }
);

export default router;
