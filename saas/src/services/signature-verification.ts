/**
 * 签名验证服务
 * 负责验证系统管理员签名
 */
import { CryptoUtils } from '../utils/crypto';
import { AutoCollectionConfig } from '../models';
import { createLogger } from '../utils/logger';
import config from '../config';

const logger = createLogger('SignatureVerificationService');

export interface TransferVerificationParams {
  enterpriseId: string;
  targetAddress: string;
  blockchainSignature: string;
  salt: string;
  timestamp: number;
}

export interface SignatureVerificationResult {
  isValid: boolean;
  details?: {
    adminSignatureValid: boolean;
    error?: string;
  };
}

export class SignatureVerificationService {
  /**
   * 验证收款地址的管理员签名
   * @param params 验证参数
   * @returns 验证结果
   */
  static async verifyCollectionAddressSignature(
    params: TransferVerificationParams
  ): Promise<SignatureVerificationResult> {
    try {
      const { enterpriseId, targetAddress, blockchainSignature, salt, timestamp } = params;

      // 1. 获取管理员公钥
      const adminPublicKey = await CryptoUtils.readPublicKeyFromFile(config.crypto.adminPublicKeyPath);
      if (!adminPublicKey) {
        logger.warn('管理员公钥未配置或读取失败，无法验证签名');
        return { isValid: false, details: { adminSignatureValid: false, error: '管理员公钥未配置或读取失败' } };
      }

      // 2. 构造原始签名数据
      const originalData = JSON.stringify({
        enterpriseId,
        targetAddress,
        salt,
        timestamp,
      });

      // 3. 验证管理员签名
      const adminSignatureValid = CryptoUtils.verifyRSASignature(
        originalData,
        blockchainSignature,
        adminPublicKey
      );

      if (!adminSignatureValid) {
        logger.warn(`管理员签名验证失败: enterpriseId=${enterpriseId}, targetAddress=${targetAddress}`);
        return { isValid: false, details: { adminSignatureValid: false, error: '管理员签名验证失败' } };
      }

      // 4. 验证时间戳（例如，30分钟内有效）
      const timeDiff = Date.now() - timestamp;
      if (timeDiff > 30 * 60 * 1000 || timeDiff < -5 * 60 * 1000) { // 30分钟有效期，允许5分钟时钟偏差
        logger.warn(`签名时间戳无效: enterpriseId=${enterpriseId}, targetAddress=${targetAddress}, timestamp=${timestamp}`);
        return { isValid: false, details: { adminSignatureValid: true, error: '签名时间戳无效或已过期' } };
      }

      return { isValid: true, details: { adminSignatureValid: true } };

    } catch (error) {
      logger.error(`验证收款地址管理员签名时发生错误: ${error}`);
      return { isValid: false, details: { adminSignatureValid: false, error: `内部服务错误: ${error}` } };
    }
  }

  /**
   * 生成用于管理员签名的原始数据
   * @param params 包含企业ID、目标地址、盐和时间戳
   * @returns 原始数据字符串
   */
  static generateAdminSignatureData(params: {
    enterpriseId: string;
    targetAddress: string;
    salt: string;
    timestamp: number;
  }): string {
    return JSON.stringify(params);
  }
}