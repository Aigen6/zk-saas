/**
 * 企业管理控制器
 * 处理企业创建、注册、审核等功能
 */
import { Request, Response } from 'express';
import { Enterprise } from '../models/index';
import { enterpriseDeploymentService } from '../services/enterprise-deployment';
import { CryptoUtils } from '../utils/crypto';
import { createLogger } from '../utils/logger';
import { ErrorCode, ApiResponse, ChainId } from '../types';

const logger = createLogger('EnterpriseController');

export class EnterpriseController {

  /**
   * @swagger
   * /enterprise/register:
   *   post:
   *     tags:
   *       - 企业管理
   *     summary: 企业注册申请
   *     description: 企业自助注册申请接口，无需认证，B端用户可直接申请企业账户
   *     security: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required:
   *               - name
   *               - contactEmail
   *             properties:
   *               name:
   *                 type: string
   *                 description: 企业名称，最长200字符，必须唯一
   *                 maxLength: 200
   *                 example: "E2E测试企业"
   *               contactEmail:
   *                 type: string
   *                 format: email
   *                 description: 联系邮箱，用于重要通知
   *                 example: "test@enterprise.com"
   *               contactPhone:
   *                 type: string
   *                 description: 联系电话，建议提供
   *                 example: "+86-138-0000-0000"
   *               businessLicense:
   *                 type: string
   *                 description: 营业执照号码或企业注册号
   *                 example: "91110000000000000X"
   *               description:
   *                 type: string
   *                 maxLength: 1000
   *                 description: 企业描述，最长1000字符
   *                 example: "用于E2E测试的模拟企业"
   *               supportedChains:
   *                 type: array
   *                 items:
   *                   type: string
   *                 description: 支持的区块链网络，默认["60", "714", "195"]
   *                 example: ["97"]
   *               webhookUrl:
   *                 type: string
   *                 format: uri
   *                 description: Webhook通知地址，必须是HTTPS
   *                 example: "https://api.enterprise.com/webhook"
   *           example:
   *             name: "E2E测试企业"
   *             contactEmail: "test@enterprise.com"
   *             contactPhone: "+86-138-0000-0000"
   *             description: "用于E2E测试的模拟企业"
   *             supportedChains: ["97"]
   *     responses:
   *       200:
   *         description: 注册成功
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 success:
   *                   type: boolean
   *                   example: true
   *                 data:
   *                   type: object
   *                   properties:
   *                     enterpriseId:
   *                       type: string
   *                       description: 企业唯一标识符
   *                       example: "9ae7bd07-6832-4f92-8c66-df5e858aedd9"
   *                     status:
   *                       type: string
   *                       description: 企业状态
   *                       example: "active"
   *                     apiKey:
   *                       type: string
   *                       description: API密钥
   *                       example: "ak_7426d8e7e489a9f2076cdef998c13e6b3bb4f115c17e55ce5fdc8c512e55d702"
   *                     apiSecret:
   *                       type: string
   *                       description: API密钥（请立即保存）
   *                       example: "as_***"
   *                     systemPublicKey:
   *                       type: string
   *                       description: 系统公钥，用于验证Webhook通知签名
   *                     deploymentResults:
   *                       type: object
   *                       description: 区块链基础设施部署结果
   *                 message:
   *                   type: string
   *                   example: "企业注册成功"
   *                 timestamp:
   *                   type: integer
   *                   example: 1703123456789
   *       400:
   *         description: 参数错误
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   *       500:
   *         description: 服务器内部错误
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   * 
   * 企业注册申请
   * 公开接口，无需认证
   */
  static async registerEnterprise(req: Request, res: Response) {
    try {
      const {
        name,
        contactEmail,
        contactPhone,
        businessLicense,
        description,
        supportedChains = ['60', '714', '195'], // 默认支持主要链
        webhookUrl
      } = req.body;

      if (!name || !contactEmail) {
        return res.status(400).json({
          success: false,
          errorCode: ErrorCode.INVALID_PARAMS,
          message: '企业名称和联系邮箱不能为空',
          timestamp: Date.now(),
        } as ApiResponse);
      }

      // 检查企业名称是否已存在
      const existingEnterprise = await Enterprise.findOne({
        where: { name }
      });

      if (existingEnterprise) {
        return res.status(400).json({
          success: false,
          errorCode: ErrorCode.INVALID_PARAMS,
          message: '企业名称已存在',
          timestamp: Date.now(),
        } as ApiResponse);
      }

      // 生成API凭证
      const apiKey = CryptoUtils.generateApiKey();
      const apiSecret = CryptoUtils.generateApiSecret();

      // 生成系统RSA密钥对
      const { publicKey: systemPublicKey, privateKey: systemPrivateKey } = CryptoUtils.generateRSAKeyPair();

      // 创建企业记录
      const enterprise = await Enterprise.create({
        name,
        apiKey,
        apiSecret,
        systemPublicKey,
        systemPrivateKey: CryptoUtils.encryptSensitiveData(systemPrivateKey, process.env.ENCRYPTION_KEY || 'default-key'),
        webhookUrl,
        webhookEvents: ['deposit', 'withdrawal', 'collection'],
        webhookRetryCount: 3,
        webhookTimeout: 30000,
        status: 'active', // 去中心化模式自动激活
        // 扩展字段
        contactEmail,
        contactPhone,
        businessLicense,
        description,
        supportedChains,
        applicationStatus: 'approved', // 去中心化模式自动审批
        appliedAt: new Date(),
        approvedAt: new Date(),
        approvalReason: '去中心化模式自动审批',
      });

      logger.info(`企业注册已自动审批: ${enterprise.id} - ${name}`);

      // 自动部署Enterprise合约到支持的链
      try {
        logger.info(`开始为企业 ${enterprise.id} 部署合约到链: ${supportedChains || ['60', '714', '195']}`);
        const deploymentResults = await enterpriseDeploymentService.deployEnterpriseToMultipleChains(
          enterprise.id,
          supportedChains || ['60', '714', '195']
        );
        logger.info(`企业 ${enterprise.id} 合约部署完成:`, deploymentResults);
      } catch (deployError) {
        logger.error(`企业 ${enterprise.id} 合约部署失败:`, deployError);
        // 合约部署失败不影响注册成功，后续可重试
      }

      res.json({
        success: true,
        data: {
          enterpriseId: enterprise.id,
          applicationStatus: 'approved',
          apiKey: apiKey,
          apiSecret: apiSecret.substring(0, 8) + '***************', // 只显示前8位
          systemPublicKey: systemPublicKey,
          message: '企业已自动审批通过，正在部署区块链基础设施...',
          estimatedDeploymentTime: '2-5分钟'
        },
        message: '企业注册申请提交成功',
        timestamp: Date.now(),
      } as ApiResponse);

    } catch (error) {
      logger.error('企业注册申请失败:', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: '企业注册申请失败',
        timestamp: Date.now(),
      } as ApiResponse);
    }
  }

  /**
   * SaaS管理员审核企业申请
   * 需要管理员权限
   */
  static async approveEnterprise(req: Request, res: Response) {
    try {
      const { enterpriseId } = req.params;
      const { approved, reason, supportedChains } = req.body;

      const enterprise = await Enterprise.findByPk(enterpriseId);
      if (!enterprise) {
        return res.status(404).json({
          success: false,
          errorCode: ErrorCode.ENTERPRISE_NOT_FOUND,
          message: '企业不存在',
          timestamp: Date.now(),
        } as ApiResponse);
      }

      if (approved) {
        // 审核通过，激活企业并部署合约
        await enterprise.update({
          status: 'active',
          applicationStatus: 'approved',
          approvedAt: new Date(),
          approvalReason: reason,
        });

        // 在支持的链上部署Enterprise合约
        const deploymentResults = await enterpriseDeploymentService.deployEnterpriseToMultipleChains(
          enterpriseId,
          supportedChains || ['60', '714', '195']
        );

        logger.info(`企业 ${enterpriseId} 审核通过，合约部署结果:`, deploymentResults);

        res.json({
          success: true,
          data: {
            enterpriseId,
            status: 'active',
            deploymentResults,
            message: '企业审核通过，区块链基础设施部署完成'
          },
          message: '企业审核通过',
          timestamp: Date.now(),
        } as ApiResponse);

      } else {
        // 审核拒绝
        await enterprise.update({
          status: 'inactive',
          applicationStatus: 'rejected',
          rejectedAt: new Date(),
          rejectionReason: reason,
        });

        res.json({
          success: true,
          data: {
            enterpriseId,
            status: 'rejected',
            reason
          },
          message: '企业申请已拒绝',
          timestamp: Date.now(),
        } as ApiResponse);
      }

    } catch (error) {
      logger.error('企业审核失败:', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: '企业审核失败',
        timestamp: Date.now(),
      } as ApiResponse);
    }
  }

  /**
   * 查询企业申请状态
   * 公开接口，通过enterpriseId查询
   */
  static async getApplicationStatus(req: Request, res: Response) {
    try {
      const { enterpriseId } = req.params;

      const enterprise = await Enterprise.findByPk(enterpriseId, {
        attributes: [
          'id', 'name', 'status', 'applicationStatus', 
          'appliedAt', 'approvedAt', 'rejectedAt', 
          'approvalReason', 'rejectionReason', 'apiKey'
        ]
      });

      if (!enterprise) {
        return res.status(404).json({
          success: false,
          errorCode: ErrorCode.ENTERPRISE_NOT_FOUND,
          message: '企业不存在',
          timestamp: Date.now(),
        } as ApiResponse);
      }

      res.json({
        success: true,
        data: {
          enterpriseId: enterprise.id,
          name: enterprise.name,
          applicationStatus: enterprise.applicationStatus || 'unknown',
          status: enterprise.status,
          apiKey: enterprise.apiKey ? enterprise.apiKey.substring(0, 8) + '***************' : null,
          appliedAt: enterprise.appliedAt,
          approvedAt: enterprise.approvedAt,
          rejectedAt: enterprise.rejectedAt,
          reason: enterprise.approvalReason || enterprise.rejectionReason,
          nextSteps: enterprise.status === 'active' ? 
            '企业已激活，可以开始使用API服务' : 
            enterprise.status === 'inactive' && enterprise.applicationStatus === 'pending' ?
            '申请审核中，请耐心等待' :
            '申请已被拒绝，请联系管理员'
        },
        message: '查询成功',
        timestamp: Date.now(),
      } as ApiResponse);

    } catch (error) {
      logger.error('查询企业申请状态失败:', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: '查询失败',
        timestamp: Date.now(),
      } as ApiResponse);
    }
  }

  /**
   * SaaS管理员查询所有企业申请
   * 需要管理员权限
   */
  static async listEnterprises(req: Request, res: Response) {
    try {
      const { 
        status, 
        applicationStatus, 
        page = 1, 
        pageSize = 20 
      } = req.query;

      const where: any = {};
      if (status) where.status = status;
      if (applicationStatus) where.applicationStatus = applicationStatus;

      const offset = (Number(page) - 1) * Number(pageSize);
      const limit = Number(pageSize);

      const { rows: enterprises, count: total } = await Enterprise.findAndCountAll({
        where,
        attributes: [
          'id', 'name', 'status', 'applicationStatus',
          'appliedAt', 'approvedAt', 'rejectedAt',
          'apiKey', 'createdAt'
        ],
        order: [['createdAt', 'DESC']],
        offset,
        limit,
      });

      res.json({
        success: true,
        data: {
          enterprises: enterprises.map(enterprise => ({
            enterpriseId: enterprise.id,
            name: enterprise.name,
            status: enterprise.status,
            applicationStatus: enterprise.applicationStatus,
            apiKey: enterprise.apiKey.substring(0, 8) + '***************',
            appliedAt: enterprise.appliedAt,
            approvedAt: enterprise.approvedAt,
            rejectedAt: enterprise.rejectedAt,
            createdAt: enterprise.createdAt,
          })),
          pagination: {
            page: Number(page),
            pageSize: Number(pageSize),
            total,
            totalPages: Math.ceil(total / Number(pageSize))
          }
        },
        message: '查询成功',
        timestamp: Date.now(),
      } as ApiResponse);

    } catch (error) {
      logger.error('查询企业列表失败:', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: '查询失败',
        timestamp: Date.now(),
      } as ApiResponse);
    }
  }

  /**
   * 企业信息更新
   * 需要企业认证
   */
  static async updateEnterprise(req: Request, res: Response) {
    try {
      const enterprise = req.enterprise!;
      const {
        name,
        contactEmail,
        contactPhone,
        description,
        webhookUrl,
        webhookEvents
      } = req.body;

      const updateData: any = {};
      if (name) updateData.name = name;
      if (contactEmail) updateData.contactEmail = contactEmail;
      if (contactPhone) updateData.contactPhone = contactPhone;
      if (description) updateData.description = description;
      if (webhookUrl) updateData.webhookUrl = webhookUrl;
      if (webhookEvents) updateData.webhookEvents = webhookEvents;

      await enterprise.update(updateData);

      logger.info(`企业 ${enterprise.id} 信息已更新`);

      res.json({
        success: true,
        data: {
          enterpriseId: enterprise.id,
          updatedFields: Object.keys(updateData)
        },
        message: '企业信息更新成功',
        timestamp: Date.now(),
      } as ApiResponse);

    } catch (error) {
      logger.error('企业信息更新失败:', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: '企业信息更新失败',
        timestamp: Date.now(),
      } as ApiResponse);
    }
  }

  /**
   * 重新生成API凭证
   * 需要企业认证
   */
  static async regenerateApiCredentials(req: Request, res: Response) {
    try {
      const enterprise = req.enterprise!;

      // 生成新的API凭证
      const newApiKey = CryptoUtils.generateApiKey();
      const newApiSecret = CryptoUtils.generateApiSecret();

              await enterprise.update({
          apiKey: newApiKey,
          apiSecret: newApiSecret,
          credentialsUpdatedAt: new Date(),
        });

      logger.info(`企业 ${enterprise.id} API凭证已重新生成`);

      res.json({
        success: true,
        data: {
          apiKey: newApiKey,
          apiSecret: newApiSecret,
          message: '请妥善保管新的API凭证，旧凭证将立即失效'
        },
        message: 'API凭证重新生成成功',
        timestamp: Date.now(),
      } as ApiResponse);

    } catch (error) {
      logger.error('重新生成API凭证失败:', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: '重新生成API凭证失败',
        timestamp: Date.now(),
      } as ApiResponse);
    }
  }
}
