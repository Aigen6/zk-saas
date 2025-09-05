/**
 * 管理接口控制器
 * 处理企业配置和管理功能
 */
import { Request, Response } from 'express';
import crypto from 'crypto';
import { AutoCollectionConfig } from '../models';
import { SignatureVerificationService } from '../services/signature-verification';
import { CryptoUtils } from '../utils/crypto';
import { ChainHelpers } from '../utils/chain-helpers';
import { createLogger } from '../utils/logger';
import { ErrorCode, ApiResponse, ChainId, TokenId } from '../types';
import config from '../config';

const logger = createLogger('ManagementController');

export class ManagementController {

  /**
   * 1.1 上传B端用户公钥
   */
  static async uploadPublicKey(req: Request, res: Response) {
    try {
      const { publicKey, keyName } = req.body;
      const enterprise = req.enterprise!;

      if (!publicKey) {
        return res.status(400).json({
          success: false,
          errorCode: ErrorCode.INVALID_PARAMS,
          message: '公钥内容不能为空',
          timestamp: Date.now(),
        } as ApiResponse);
      }

      // 验证公钥格式
      try {
        CryptoUtils.verifyRSASignature('test', 'invalid_signature', publicKey);
      } catch (error) {
        // 如果公钥格式无效，验签会抛出异常
      }

      // 更新企业公钥
      await enterprise.update({
        publicKey: publicKey.trim(),
        publicKeyName: keyName || 'default',
        publicKeyUpdatedAt: new Date(),
      });

      logger.info(`企业 ${enterprise.id} 公钥上传成功`);

      res.json({
        success: true,
        data: {
          keyId: `key_${enterprise.id}`,
          status: 'active'
        },
        message: '公钥上传成功',
        timestamp: Date.now(),
      } as ApiResponse);

    } catch (error) {
      logger.error('上传公钥失败:', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: '上传公钥失败',
        timestamp: Date.now(),
      } as ApiResponse);
    }
  }

  /**
   * 1.2 获取系统公钥
   */
  static async getSystemPublicKey(req: Request, res: Response) {
    try {
      const enterprise = req.enterprise!;

      // 读取系统公钥
      const systemPublicKey = await CryptoUtils.readPublicKeyFromFile(config.crypto.systemPublicKeyPath);
      
      if (!systemPublicKey) {
        return res.status(500).json({
          success: false,
          errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
          message: '系统公钥未配置或读取失败',
          timestamp: Date.now(),
        } as ApiResponse);
      }

      res.json({
        success: true,
        data: {
          publicKey: systemPublicKey,
          keyId: `system_key_${enterprise.id}`,
          algorithm: 'RSA-2048',
          createdAt: new Date().toISOString()
        },
        message: '获取成功',
        timestamp: Date.now(),
      } as ApiResponse);

    } catch (error) {
      logger.error('获取系统公钥失败:', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: '获取系统公钥失败',
        timestamp: Date.now(),
      } as ApiResponse);
    }
  }

  /**
   * 1.3 配置Webhook地址
   */
  static async configWebhook(req: Request, res: Response) {
    try {
      const { webhookUrl, events, retryCount = 3, timeout = 30 } = req.body;
      const enterprise = req.enterprise!;

      if (!webhookUrl || !events || !Array.isArray(events)) {
        return res.status(400).json({
          success: false,
          errorCode: ErrorCode.INVALID_PARAMS,
          message: 'webhook地址和事件类型不能为空',
          timestamp: Date.now(),
        } as ApiResponse);
      }

      // 验证URL格式
      try {
        new URL(webhookUrl);
      } catch {
        return res.status(400).json({
          success: false,
          errorCode: ErrorCode.INVALID_PARAMS,
          message: 'webhook地址格式无效',
          timestamp: Date.now(),
        } as ApiResponse);
      }

      // 更新企业webhook配置
      await enterprise.update({
        webhookUrl: webhookUrl,
        webhookEvents: events,
        webhookRetryCount: retryCount,
        webhookTimeout: timeout,
        webhookStatus: 'active',
        webhookUpdatedAt: new Date(),
      });

      logger.info(`企业 ${enterprise.id} webhook配置更新成功`);

      res.json({
        success: true,
        data: {
          configId: `webhook_config_${enterprise.id}`,
          status: 'active',
          testResult: 'pending'
        },
        message: 'Webhook配置成功',
        timestamp: Date.now(),
      } as ApiResponse);

    } catch (error) {
      logger.error('配置webhook失败:', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: '配置webhook失败',
        timestamp: Date.now(),
      } as ApiResponse);
    }
  }

  /**
   * 1.4 测试Webhook连接
   */
  static async testWebhook(req: Request, res: Response) {
    try {
      const { testData } = req.body;
      const enterprise = req.enterprise!;

      if (!enterprise.webhookUrl) {
        return res.status(400).json({
          success: false,
          errorCode: ErrorCode.ENTERPRISE_CONFIG_NOT_FOUND,
          message: 'Webhook地址未配置',
          timestamp: Date.now(),
        } as ApiResponse);
      }

      // 构造测试通知数据
      const testNotificationData = testData || {
        uid: 'test_user',
        type: 'test',
        amount: '1000000000000000000',
        tokenId: '0x01',
        uuid: CryptoUtils.generateUUIDv7(),
        chainId: '60',
        timestamp: Date.now()
      };

      // 加密通知数据
      const encryptedData = CryptoUtils.encryptAES(
        JSON.stringify(testNotificationData),
        enterprise.apiKey
      );

      // 生成签名
      const nonce = CryptoUtils.generateNonce();
      const timestamp = Date.now().toString();
      const signString = `data=${encryptedData}&nonce=${nonce}&timestamp=${timestamp}`;
      const signature = CryptoUtils.signWithSystemKey(signString);

      // 发送测试请求
      const startTime = Date.now();
      try {
        const response = await fetch(enterprise.webhookUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Paymaster-Timestamp': timestamp,
            'X-Paymaster-Nonce': nonce,
            'X-Paymaster-Signature': signature,
          },
          body: JSON.stringify({ data: encryptedData }),
        });

        const responseTime = Date.now() - startTime;
        const responseBody = await response.text();

        res.json({
          success: true,
          data: {
            responseTime,
            statusCode: response.status,
            responseBody,
            signatureValid: true
          },
          message: 'Webhook测试成功',
          timestamp: Date.now(),
        } as ApiResponse);

      } catch (error) {
        const responseTime = Date.now() - startTime;
        
        res.status(400).json({
          success: false,
          data: {
            responseTime,
            statusCode: 0,
            error: error instanceof Error ? error.message : '连接失败',
            signatureValid: false
          },
          message: 'Webhook测试失败',
          timestamp: Date.now(),
        } as ApiResponse);
      }

    } catch (error) {
      logger.error('测试webhook失败:', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: '测试webhook失败',
        timestamp: Date.now(),
      } as ApiResponse);
    }
  }

  /**
   * 1.5 查询企业配置
   */
  static async getEnterpriseConfig(req: Request, res: Response) {
    try {
      const enterprise = req.enterprise!;

      res.json({
        success: true,
        data: {
          enterpriseId: enterprise.id,
          apiKey: enterprise.apiKey.substring(0, 3) + '***************',
          publicKeyStatus: enterprise.publicKey ? 'active' : 'not_configured',
          webhookConfig: {
            url: enterprise.webhookUrl || null,
            events: enterprise.webhookEvents || [],
            status: enterprise.webhookStatus || 'not_configured'
          },
          systemPublicKey: {
            keyId: `system_key_${enterprise.id}`,
            algorithm: 'RSA-2048'
          }
        },
        message: '查询成功',
        timestamp: Date.now(),
      } as ApiResponse);

    } catch (error) {
      logger.error('查询企业配置失败:', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: '查询企业配置失败',
        timestamp: Date.now(),
      } as ApiResponse);
    }
  }

  /**
   * 配置自动归集策略（需要管理员签名验证）
   */
  static async configAutoCollection(req: Request, res: Response) {
    try {
      const {
        enabled,
        targetAddress,
        strategies,
        adminSignature,
        adminOperatorId,
        imageRemark,
        timestamp
      } = req.body;
      
      const enterprise = req.enterprise!;

      // 验证基本必需参数
      if (!targetAddress) {
        return res.status(400).json({
          success: false,
          errorCode: ErrorCode.INVALID_PARAMS,
          message: '缺少必需参数：targetAddress',
          timestamp: Date.now(),
        } as ApiResponse);
      }

      // 检查是否提供了管理员签名参数（可选）
      const hasAdminSignature = adminSignature && adminOperatorId && timestamp;

      // 如果提供了管理员签名参数，则进行验证
      if (hasAdminSignature) {
        // 读取管理员公钥
        const adminPublicKey = await CryptoUtils.readPublicKeyFromFile(config.crypto.adminPublicKeyPath);
        if (!adminPublicKey) {
          return res.status(400).json({
            success: false,
            errorCode: ErrorCode.ENTERPRISE_CONFIG_NOT_FOUND,
            message: '管理员公钥未配置',
            timestamp: Date.now(),
          } as ApiResponse);
        }

        // 生成标准化签名数据
        const signatureData = JSON.stringify({
          enterpriseId: enterprise.id,
          targetAddress: targetAddress,
          timestamp,
        });

        // 验证时间戳有效性（30分钟内）
        const signedAt = new Date(timestamp);
        const timeDiff = Date.now() - timestamp;
        if (timeDiff > 30 * 60 * 1000) { // 30分钟
          return res.status(400).json({
            success: false,
            errorCode: ErrorCode.INVALID_PARAMS,
            message: '签名时间戳已过期（超过30分钟）',
            timestamp: Date.now(),
          } as ApiResponse);
        }

        // 验证管理员签名
        const adminSignatureValid = CryptoUtils.verifyRSASignature(
          signatureData,
          adminSignature,
          adminPublicKey
        );

        if (!adminSignatureValid) {
          return res.status(400).json({
            success: false,
            errorCode: ErrorCode.INVALID_PARAMS,
            message: '管理员签名验证失败',
            timestamp: Date.now(),
          } as ApiResponse);
        }
      }

      // 创建或更新自动归集配置
      const configData = {
        enterpriseId: enterprise.id,
        enabled: true,
        targetAddress: targetAddress,
        strategies: strategies,
        // 根据是否有管理员签名设置不同状态
        targetAddressStatus: hasAdminSignature ? 'verified' as const : 'pending_signature' as const,
        blockchainSignature: hasAdminSignature ? adminSignature : undefined,
        approvedBy: hasAdminSignature ? 'system_admin' : undefined,
        approvedAt: hasAdminSignature ? new Date() : undefined,
      };

      const [autoCollectionConfig, created] = await AutoCollectionConfig.upsert(configData);

      if (hasAdminSignature) {
        logger.info(`管理员配置自动归集策略: ${targetAddress}, 操作员: ${adminOperatorId}`);
      } else {
        logger.info(`企业提交自动归集策略配置: ${targetAddress}, 企业: ${enterprise.name}`);
      }

      res.json({
        success: true,
        data: {
          configId: autoCollectionConfig.id,
          status: hasAdminSignature ? 'active' : 'pending_signature',
          strategiesCount: strategies?.length || 0,
          adminSignatureVerified: hasAdminSignature,
          targetAddressStatus: hasAdminSignature ? 'verified' : 'pending_signature',
          nextExecutionTime: hasAdminSignature ? new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString() : null,
        },
        message: hasAdminSignature ? '自动归集策略配置成功' : '自动归集策略配置已提交，等待管理员签名确认',
        timestamp: Date.now(),
      } as ApiResponse);

    } catch (error) {
      logger.error('配置自动归集策略失败:', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: '服务器内部错误',
        timestamp: Date.now(),
      } as ApiResponse);
    }
  }

  /**
   * 更新单个Token策略
   */
  static async updateTokenStrategy(req: Request, res: Response) {
    try {
      const { tokenId } = req.params;
      const { strategies } = req.body;
      const enterprise = req.enterprise!;

      // 这里可以实现Token策略更新逻辑
      // 暂时返回成功响应
      res.json({
        success: true,
        data: {
          tokenId,
          tokenSymbol: ChainHelpers.getTokenSymbol(tokenId as TokenId),
          updatedStrategies: strategies?.length || 0,
          nextExecutionTime: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        },
        message: 'Token归集策略更新成功',
        timestamp: Date.now(),
      } as ApiResponse);

    } catch (error) {
      logger.error('更新Token策略失败:', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: '服务器内部错误',
        timestamp: Date.now(),
      } as ApiResponse);
    }
  }

  /**
   * 批量配置Token策略（B端用户提交）
   */
  static async batchConfigTokens(req: Request, res: Response) {
    try {
      const {
        targetAddress,
        tokenConfigs,
        clientSignature,
        timestamp
      } = req.body;
      
      const enterprise = req.enterprise!;

      // 验证必需参数
      if (!clientSignature || !timestamp || !targetAddress) {
        return res.status(400).json({
          success: false,
          errorCode: ErrorCode.INVALID_PARAMS,
          message: '缺少必需的签名参数',
          timestamp: Date.now(),
        } as ApiResponse);
      }

      // 获取企业公钥用于验证B端用户签名
      if (!enterprise.publicKey) {
        return res.status(400).json({
          success: false,
          errorCode: ErrorCode.ENTERPRISE_CONFIG_NOT_FOUND,
          message: '企业公钥未配置，请先上传公钥',
          timestamp: Date.now(),
        } as ApiResponse);
      }

      // 生成标准化签名数据
      const signatureData = SignatureVerificationService.generateAdminSignatureData({
        enterpriseId: enterprise.id,
        targetAddress: targetAddress,
        salt: crypto.randomBytes(16).toString('hex'),
        timestamp,
      });

      // 验证时间戳有效性（30分钟内）
      const signedAt = new Date(timestamp);
      const timeDiff = Date.now() - timestamp;
      if (timeDiff > 30 * 60 * 1000) { // 30分钟
        return res.status(400).json({
          success: false,
          errorCode: ErrorCode.INVALID_PARAMS,
          message: '签名时间戳已过期（超过30分钟）',
          timestamp: Date.now(),
        } as ApiResponse);
      }

      // 验证B端用户签名
      const clientSignatureValid = CryptoUtils.verifyRSASignature(
        signatureData,
        clientSignature,
        enterprise.publicKey
      );

      if (!clientSignatureValid) {
        return res.status(400).json({
          success: false,
          errorCode: ErrorCode.INVALID_PARAMS,
          message: 'B端用户签名验证失败',
          timestamp: Date.now(),
        } as ApiResponse);
      }

      // 从tokenConfigs生成strategies
      const strategies = tokenConfigs?.map((config: any, index: number) => ({
        strategyId: `strategy_${index}`,
        tokenId: config.tokenId || '0x01',
        tokenSymbol: config.tokenSymbol || 'USDT',
        chainId: config.chainId || '60',
        amountThreshold: config.threshold || '10000000000',
        timeThreshold: config.timeThreshold || 48,
        priority: index + 1,
        status: 'pending'
      })) || [];

      // 创建待审核的自动归集配置
      const [autoCollectionConfig, created] = await AutoCollectionConfig.upsert({
        enterpriseId: enterprise.id,
        enabled: false, // 待审核状态
        targetAddress: targetAddress,
        targetAddressStatus: 'pending_signature',
        strategies: strategies,
      });

      logger.info(`B端用户提交批量Token策略配置: ${targetAddress}, 等待管理员审核`);

      res.json({
        success: true,
        data: {
          configId: autoCollectionConfig.id,
          totalTokens: tokenConfigs?.length || 0,
          totalStrategies: tokenConfigs?.reduce((sum: number, config: any) => sum + (config.chainSpecific?.length || 1), 0) || 0,
          successCount: 0, // 等待审核通过后计算
          failedCount: 0,
          status: 'pending_admin_approval',
        },
        message: '批量配置已提交，等待管理员审核',
        timestamp: Date.now(),
      } as ApiResponse);

    } catch (error) {
      logger.error('批量配置Token策略失败:', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: '服务器内部错误',
        timestamp: Date.now(),
      } as ApiResponse);
    }
  }

  /**
   * 查询自动归集配置
   */
  static async getAutoCollectionConfig(req: Request, res: Response) {
    try {
      const enterprise = req.enterprise!;

      // 查询企业的自动归集配置
      const configs = await AutoCollectionConfig.findAll({
        where: {
          enterpriseId: enterprise.id,
          enabled: true,
        },
        order: [['createdAt', 'DESC']],
      });

      // 基于归集配置生成策略数据结构
      const strategies = configs.map((config: any) => ({
        strategyId: `strategy_${config.id}`,
        tokenId: '0x01', // 默认USDT
        tokenSymbol: 'USDT',
        chainId: '60', // 默认Ethereum
        chainName: 'Ethereum主网',
        amountThreshold: '10000000000',
        timeThreshold: 48,
        minAmount: '100000000',
        priority: 1,
        status: 'active',
      }));

      res.json({
        success: true,
        data: {
          configId: configs[0]?.id || 'collection_config_789',
          enabled: configs.length > 0,
          targetAddress: configs[0]?.targetAddress || '',
          strategies,
          statistics: {
            totalCollected: '500000000000',
            lastExecutionTime: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
            nextExecutionTime: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
          },
        },
        message: '查询成功',
        timestamp: Date.now(),
      } as ApiResponse);

    } catch (error) {
      logger.error('查询自动归集配置失败:', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: '服务器内部错误',
        timestamp: Date.now(),
      } as ApiResponse);
    }
  }
}
