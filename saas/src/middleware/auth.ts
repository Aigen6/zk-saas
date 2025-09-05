/**
 * API认证和签名验证中间件
 * 实现API密钥认证和RSA数字签名验证
 */
import { Request, Response, NextFunction } from 'express';
import { Enterprise } from '../models';
import { CryptoUtils } from '../utils/crypto';
import { createLogger } from '../utils/logger';
import { ErrorCode } from '../types';
import Redis from 'ioredis';
import config from '../config';

const logger = createLogger('AuthMiddleware');

// Redis客户端用于nonce去重
const redis = new Redis({
  host: config.redis.host,
  port: config.redis.port,
  password: config.redis.password,
  db: config.redis.db,
});

// 扩展Request接口
declare global {
  namespace Express {
    interface Request {
      enterprise?: Enterprise;
      apiKey?: string;
      timestamp?: string;
      nonce?: string;
      signature?: string;
    }
  }
}

/**
 * API密钥认证中间件
 */
export async function apiKeyAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const apiKey = req.headers['x-paymaster-apikey'] as string;
    
    if (!apiKey) {
      return res.status(401).json({
        success: false,
        message: 'API密钥缺失',
        timestamp: Date.now(),
      });
    }

    // 查找企业
    const enterprise = await Enterprise.findOne({
      where: { 
        apiKey,
        status: 'active'
      }
    });

    logger.debug('API密钥验证:', {
      apiKey: apiKey?.substring(0, 10) + '...',
      foundEnterprise: !!enterprise,
      enterpriseStatus: enterprise?.status,
      applicationStatus: enterprise?.applicationStatus
    });

    if (!enterprise) {
      logger.error('API密钥验证失败:', {
        apiKey: apiKey?.substring(0, 10) + '...',
        reason: '企业未找到或状态非active'
      });
      return res.status(401).json({
        success: false,
        message: 'API密钥无效或已禁用',
        timestamp: Date.now(),
      });
    }

    // 将企业信息附加到请求对象
    req.enterprise = enterprise;
    req.apiKey = apiKey;
    
    next();
  } catch (error) {
    logger.error('API密钥认证失败:', error);
    res.status(500).json({
      success: false,
      errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
      message: '认证服务异常',
      timestamp: Date.now(),
    });
  }
}

/**
 * 数字签名验证中间件
 */
export async function signatureAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const timestamp = req.headers['x-paymaster-timestamp'] as string;
    const nonce = req.headers['x-paymaster-nonce'] as string;
    const signature = req.headers['x-paymaster-signature'] as string;
    
    if (!timestamp || !nonce || !signature) {
      return res.status(400).json({
        success: false,
        errorCode: ErrorCode.INVALID_PARAMS,
        message: '签名参数缺失',
        timestamp: Date.now(),
      });
    }

    // 验证时间戳（5分钟有效期）
    if (!CryptoUtils.isTimestampValid(timestamp, 5)) {
      return res.status(400).json({
        success: false,
        errorCode: ErrorCode.INVALID_PARAMS,
        message: '请求时间戳已过期',
        timestamp: Date.now(),
      });
    }

    // 验证nonce防重放
    const nonceKey = `nonce:${req.enterprise!.id}:${nonce}`;
    const nonceExists = await redis.exists(nonceKey);
    
    if (nonceExists) {
      return res.status(400).json({
        success: false,
        errorCode: ErrorCode.INVALID_PARAMS,
        message: 'nonce已被使用',
        timestamp: Date.now(),
      });
    }

    // 构建签名字符串（不包含apiSecret，apiSecret仅用于验证）
    const signatureParams: Record<string, any> = {
      apiKey: req.apiKey!,
      timestamp,
      nonce,
    };

    // 添加请求体参数
    if (req.body && Object.keys(req.body).length > 0) {
      Object.assign(signatureParams, req.body);
    }

    // 添加查询参数
    if (req.query && Object.keys(req.query).length > 0) {
      Object.assign(signatureParams, req.query);
    }

    const signatureString = CryptoUtils.buildSignatureString(signatureParams);
    
    logger.debug('后端签名字符串构建:', {
      signatureParams,
      signatureString,
      signatureStringLength: signatureString.length
    });
    
    // 验证RSA签名
    if (!req.enterprise!.publicKey) {
      return res.status(400).json({
        success: false,
        errorCode: ErrorCode.ENTERPRISE_CONFIG_NOT_FOUND,
        message: '企业公钥未配置',
        timestamp: Date.now(),
      });
    }

    const isValidSignature = CryptoUtils.verifyRSASignature(
      signatureString,
      signature,
      req.enterprise!.publicKey
    );

    if (!isValidSignature) {
      return res.status(401).json({
        success: false,
        message: '数字签名验证失败',
        timestamp: Date.now(),
      });
    }

    // 记录nonce防重放（5分钟过期）
    await redis.setex(nonceKey, 300, '1');

    // 将签名信息附加到请求对象
    req.timestamp = timestamp;
    req.nonce = nonce;
    req.signature = signature;

    next();
  } catch (error) {
    logger.error('数字签名验证失败:', error);
    res.status(500).json({
      success: false,
      errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
      message: '签名验证服务异常',
      timestamp: Date.now(),
    });
  }
}

/**
 * 完整认证中间件（API密钥 + 数字签名）
 */
export function fullAuth(req: Request, res: Response, next: NextFunction) {
  apiKeyAuth(req, res, (err) => {
    if (err) return next(err);
    signatureAuth(req, res, next);
  });
}

/**
 * 可选的签名验证中间件（仅用于某些不需要强制签名的接口）
 */
export async function optionalSignatureAuth(req: Request, res: Response, next: NextFunction) {
  const signature = req.headers['x-paymaster-signature'] as string;
  
  if (!signature) {
    // 没有签名，跳过验证
    return next();
  }
  
  // 有签名，执行验证
  return signatureAuth(req, res, next);
}

/**
 * 企业状态检查中间件
 */
export function checkEnterpriseStatus(req: Request, res: Response, next: NextFunction) {
  if (!req.enterprise) {
    return res.status(401).json({
      success: false,
      message: '企业认证信息缺失',
      timestamp: Date.now(),
    });
  }

  if (req.enterprise.status !== 'active') {
    return res.status(403).json({
      success: false,
      message: '企业账户已禁用',
      timestamp: Date.now(),
    });
  }

  next();
}

/**
 * Webhook配置检查中间件
 */
export function checkWebhookConfig(req: Request, res: Response, next: NextFunction) {
  if (!req.enterprise?.webhookUrl) {
    return res.status(400).json({
      success: false,
      errorCode: ErrorCode.ENTERPRISE_CONFIG_NOT_FOUND,
      message: 'Webhook地址未配置',
      timestamp: Date.now(),
    });
  }

  next();
}

