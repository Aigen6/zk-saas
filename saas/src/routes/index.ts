/**
 * 路由配置
 * 按照API文档组织路由结构
 */
import { Router } from 'express';
import { ManagementController } from '../controllers/management';
import { BusinessController } from '../controllers/business';
import { QueryController } from '../controllers/query';
import { EnterpriseController } from '../controllers/enterprise';
import { AdminController } from '../controllers/admin';
import { AdminContractsController } from '../controllers/admin-contracts';
import schedulerRoutes from './scheduler';
import { 
  fullAuth, 
  apiKeyAuth, 
  checkEnterpriseStatus,
  checkWebhookConfig 
} from '../middleware/auth';
import { 
  authenticateAdmin, 
  requireAdminRole,
  adminLogin,
  adminLogout
} from '../middleware/admin-auth';
import { validate } from '../middleware/validation';
import {
  uploadPublicKeyValidation,
  webhookConfigValidation,
  autoCollectionConfigValidation,
  generateAddressValidation,
  withdrawalRequestValidation,
  createOrderValidation,
  orderStatusValidation,
  withdrawalStatusValidation,
  addressPoolValidation,
  recordQueryValidation
} from '../middleware/validation';

const router: Router = Router();

// ==================== 配置类接口 🔧 ====================

/**
 * 1.1 上传B端用户公钥
 */
router.post('/management/upload-public-key', 
  apiKeyAuth,
  checkEnterpriseStatus,
  validate(uploadPublicKeyValidation),
  ManagementController.uploadPublicKey
);

/**
 * 1.2 获取系统公钥
 */
router.get('/management/system-public-key',
  apiKeyAuth,
  checkEnterpriseStatus,
  ManagementController.getSystemPublicKey
);

/**
 * 1.3 配置Webhook地址
 */
router.post('/management/webhook-config',
  apiKeyAuth,
  checkEnterpriseStatus,
  validate(webhookConfigValidation),
  ManagementController.configWebhook
);

/**
 * 1.4 测试Webhook连接
 */
router.post('/management/webhook-test',
  apiKeyAuth,
  checkEnterpriseStatus,
  checkWebhookConfig,
  ManagementController.testWebhook
);

/**
 * 1.5 查询企业配置
 */
router.get('/management/enterprise-config',
  apiKeyAuth,
  checkEnterpriseStatus,
  ManagementController.getEnterpriseConfig
);

/**
 * 1.6 配置自动归集策略
 */
router.post('/management/auto-collection-config',
  fullAuth,
  checkEnterpriseStatus,
  validate(autoCollectionConfigValidation),
  ManagementController.configAutoCollection
);

/**
 * 1.7 更新单个Token策略
 */
router.put('/management/auto-collection-config/token/:tokenId',
  fullAuth,
  checkEnterpriseStatus,
  ManagementController.updateTokenStrategy
);

/**
 * 1.8 批量配置Token策略
 */
router.post('/management/auto-collection-config/batch',
  fullAuth,
  checkEnterpriseStatus,
  ManagementController.batchConfigTokens
);

// ==================== 业务类接口 💼 ====================

/**
 * 2.1 生成充值地址
 */
router.post('/deposit/generate-address',
  fullAuth,
  checkEnterpriseStatus,
  validate(generateAddressValidation),
  BusinessController.generateDepositAddress
);

/**
 * 2.1.1 预测确定性充值地址
 */
router.post('/deposit/predict-address',
  fullAuth,
  checkEnterpriseStatus,
  validate(generateAddressValidation), // 使用相同的验证规则
  BusinessController.predictDepositAddress
);

/**
 * 2.2 提现申请
 */
router.post('/withdrawal/request',
  fullAuth,
  checkEnterpriseStatus,
  validate(withdrawalRequestValidation),
  BusinessController.createWithdrawalRequest
);

/**
 * 2.3 创建支付订单
 */
router.post('/order/create',
  fullAuth,
  checkEnterpriseStatus,
  validate(createOrderValidation),
  BusinessController.createPaymentOrder
);

/**
 * 2.4 执行安全提现转账
 */
router.post('/withdrawal/execute/:withdrawalId',
  fullAuth,
  checkEnterpriseStatus,
  BusinessController.executeSecureWithdrawal
);

/**
 * 2.5 批量执行安全转账
 */
router.post('/transfer/batch-execute',
  fullAuth,
  checkEnterpriseStatus,
  BusinessController.batchExecuteSecureTransfers
);

// 安全地址管理功能已集成到管理端接口和自动归集配置中

// ==================== 查询类接口 🔍 ====================

/**
 * 3.1 查询企业地址池
 */
router.get('/management/address-pools/:chainId',
  apiKeyAuth,
  checkEnterpriseStatus,
  validate(addressPoolValidation),
  QueryController.getAddressPools
);

/**
 * 3.2 查询订单状态
 */
router.get('/order/status/:orderId',
  apiKeyAuth,
  checkEnterpriseStatus,
  validate(orderStatusValidation),
  QueryController.getOrderStatus
);

/**
 * 3.3 查询提现申请状态
 */
router.get('/withdrawal/status/:uid/:id',
  apiKeyAuth,
  checkEnterpriseStatus,
  validate(withdrawalStatusValidation),
  QueryController.getWithdrawalStatus
);

/**
 * 3.4 查询充值记录
 */
router.get('/management/deposit-records',
  apiKeyAuth,
  checkEnterpriseStatus,
  validate(recordQueryValidation),
  QueryController.getDepositRecords
);

/**
 * 3.5 查询提现记录
 */
router.get('/management/withdrawal-records',
  apiKeyAuth,
  checkEnterpriseStatus,
  validate(recordQueryValidation),
  QueryController.getWithdrawalRecords
);

/**
 * 3.6 查询自动归集配置
 */
router.get('/management/auto-collection-config',
  apiKeyAuth,
  checkEnterpriseStatus,
  ManagementController.getAutoCollectionConfig
);

/**
 * 3.7 查询归集记录
 */
router.get('/management/collection-records',
  apiKeyAuth,
  checkEnterpriseStatus,
  validate(recordQueryValidation),
  QueryController.getCollectionRecords
);

// ==================== 企业管理接口 🏢 ====================

/**
 * 企业注册申请（公开接口）
 */
router.post('/enterprise/register',
  EnterpriseController.registerEnterprise
);

/**
 * 查询企业申请状态（公开接口）
 */
router.get('/enterprise/status/:enterpriseId',
  EnterpriseController.getApplicationStatus
);

/**
 * 企业信息更新
 */
router.put('/enterprise/update',
  apiKeyAuth,
  checkEnterpriseStatus,
  EnterpriseController.updateEnterprise
);

/**
 * 重新生成API凭证
 */
router.post('/enterprise/regenerate-credentials',
  apiKeyAuth,
  checkEnterpriseStatus,
  EnterpriseController.regenerateApiCredentials
);

// ==================== 管理员认证接口 🔐 ====================

/**
 * 管理员登录
 */
router.post('/admin/login', adminLogin);

/**
 * 管理员登出
 */
router.post('/admin/logout', 
  authenticateAdmin, 
  adminLogout
);

// ==================== 管理端接口 👨‍💼 ====================

/**
 * 4.1 查询待签名的收款地址
 */
router.get('/admin/collection-addresses/pending',
  authenticateAdmin,
  requireAdminRole(['address_approver', 'super_admin']),
  AdminController.getPendingCollectionAddresses
);

/**
 * 4.2 设置收款地址签名
 */
router.post('/admin/collection-addresses/:configId/sign',
  authenticateAdmin,
  requireAdminRole(['address_approver', 'super_admin']),
  AdminController.signCollectionAddress
);

// ==================== 管理员合约部署接口 🏗️ ====================

/**
 * 部署Factory合约
 */
router.post('/admin/contracts/deploy-factory',
  authenticateAdmin,
  requireAdminRole(['super_admin']),
  AdminContractsController.deployFactory
);

/**
 * 批量部署Factory合约
 */
router.post('/admin/contracts/batch-deploy-factory',
  authenticateAdmin,
  requireAdminRole(['super_admin']),
  AdminContractsController.batchDeployFactory
);

/**
 * 部署Enterprise合约
 */
router.post('/admin/contracts/deploy-enterprise',
  authenticateAdmin,
  requireAdminRole(['super_admin']),
  AdminContractsController.deployEnterpriseContract
);

/**
 * 批量部署Enterprise合约
 */
router.post('/admin/contracts/batch-deploy-enterprise',
  authenticateAdmin,
  requireAdminRole(['super_admin']),
  AdminContractsController.batchDeployEnterpriseContract
);

/**
 * 获取合约状态
 */
router.get('/admin/contracts/status/:chainId?',
  authenticateAdmin,
  requireAdminRole(['super_admin', 'read_only_admin']),
  AdminContractsController.getContractsOverview
);

/**
 * 4.3 查询企业审计日志
 */
router.get('/admin/enterprises/:enterpriseId/audit-logs',
  authenticateAdmin,
  requireAdminRole(['super_admin', 'read_only_admin']),
  AdminController.getEnterpriseAuditLogs
);

/**
 * 4.4 查询管理员操作日志
 */
router.get('/admin/operation-logs',
  authenticateAdmin,
  requireAdminRole('super_admin'),
  AdminController.getAdminOperationLogs
);

/**
 * 获取审计统计信息
 */
router.get('/admin/audit-statistics',
  authenticateAdmin,
  requireAdminRole(['super_admin', 'read_only_admin']),
  AdminController.getAuditStatistics
);

// ==================== SaaS管理员接口 (已简化，去中心化) 🏢 ====================

/**
 * 审核企业申请（已移除，采用去中心化模式）
 */
// router.post('/admin/enterprise/:enterpriseId/approve', ...);

/**
 * 查询所有企业申请（已移除，采用去中心化模式）  
 */
// router.get('/admin/enterprises', ...);

// ==================== 资产归集定时任务接口 ⏰ ====================

/**
 * 定时任务调度器管理
 */
router.use('/admin/scheduler', schedulerRoutes);

// ==================== 健康检查和系统接口 ====================

/**
 * 健康检查
 */
router.get('/health', async (req, res) => {
  try {
    // 检查数据库连接
    const { sequelize } = await import('../models');
    await sequelize.authenticate();
    
    // 检查区块链监听器状态（如果启用）
    let blockchainMonitorStatus = { status: 'disabled' };
    if (process.env.ENABLE_BLOCKCHAIN_MONITOR !== 'false') {
      try {
        // 这里需要从全局变量或单例获取监听器状态
        // 暂时返回基础状态
        blockchainMonitorStatus = { status: 'unknown' };
      } catch (error: any) {
        blockchainMonitorStatus = { status: 'error' };
      }
    }

    res.json({
      success: true,
      data: {
        status: 'healthy',
        timestamp: Date.now(),
        version: '1.0.0',
        uptime: process.uptime(),
        services: {
          database: 'connected',
          blockchainMonitor: blockchainMonitorStatus.status
        }
      },
      message: '系统运行正常',
      timestamp: Date.now()
    });
  } catch (error) {
    res.status(503).json({
      success: false,
      data: {
        status: 'unhealthy',
        timestamp: Date.now(),
        version: '1.0.0',
        uptime: process.uptime(),
        error: (error as Error).message
      },
      message: '系统服务异常',
      timestamp: Date.now()
    });
  }
});

/**
 * 系统信息
 */
router.get('/info', (req, res) => {
  res.json({
    success: true,
    data: {
      name: 'Paymaster SaaS API',
      version: '1.0.0',
      description: 'Paymaster隐私收付款系统 SaaS API服务',
      author: 'ZKPay Team',
      license: 'MIT',
      endpoints: {
        local: 'http://localhost:3000/api',
        production: 'https://frontend.priswap.network/api'
      },
      documentation: '/api/docs',
      supportedChains: ['60', '714', '195', '0'],
      supportedTokens: ['0x01', '0x02', '0x03', '0x04']
    },
    message: '系统信息查询成功',
    timestamp: Date.now()
  });
});

export default router;
