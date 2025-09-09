/**
 * 统一ID生成工具
 * 提供各种类型的ID生成方法
 */
import { CryptoUtils } from './crypto';

export class IdGenerator {
  /**
   * 生成UUID v7 (时间排序)
   */
  static generateUUID(): string {
    return CryptoUtils.generateUUIDv7();
  }

  /**
   * 生成订单ID
   * 格式: ORD-YYYYMMDD-XXXXXXXX
   */
  static generateOrderId(): string {
    const date = new Date();
    const dateStr = date.toISOString().slice(0, 10).replace(/-/g, '');
    const random = Math.random().toString(36).substring(2, 10).toUpperCase();
    return `ORD-${dateStr}-${random}`;
  }

  /**
   * 生成提现ID
   * 格式: WTH-YYYYMMDD-XXXXXXXX
   */
  static generateWithdrawalId(): string {
    const date = new Date();
    const dateStr = date.toISOString().slice(0, 10).replace(/-/g, '');
    const random = Math.random().toString(36).substring(2, 10).toUpperCase();
    return `WTH-${dateStr}-${random}`;
  }

  /**
   * 生成转账订单ID
   * 格式: TRF-YYYYMMDD-XXXXXXXX
   */
  static generateTransferOrderId(): string {
    const date = new Date();
    const dateStr = date.toISOString().slice(0, 10).replace(/-/g, '');
    const random = Math.random().toString(36).substring(2, 10).toUpperCase();
    return `TRF-${dateStr}-${random}`;
  }

  /**
   * 生成企业ID
   * 格式: ENT-XXXXXXXX-XXXX
   */
  static generateEnterpriseId(): string {
    const part1 = Math.random().toString(36).substring(2, 10).toUpperCase();
    const part2 = Math.random().toString(36).substring(2, 6).toUpperCase();
    return `ENT-${part1}-${part2}`;
  }

  /**
   * 生成API Key
   * 格式: 32字符随机字符串
   */
  static generateApiKey(): string {
    const crypto = require('crypto');
    return crypto.randomBytes(16).toString('hex');
  }

  /**
   * 生成API Secret
   * 格式: 64字符随机字符串
   */
  static generateApiSecret(): string {
    const crypto = require('crypto');
    return crypto.randomBytes(32).toString('hex');
  }

  /**
   * 生成短ID (8位)
   * 用于日志显示等场景
   */
  static generateShortId(): string {
    return Math.random().toString(36).substring(2, 10);
  }

  /**
   * 从完整UUID生成短ID
   */
  static shortenUUID(uuid: string): string {
    return uuid.replace(/-/g, '').substring(0, 8);
  }

  /**
   * 生成追踪ID (用于请求追踪)
   * 格式: trace-timestamp-random
   */
  static generateTraceId(): string {
    const timestamp = Date.now().toString(36);
    const random = Math.random().toString(36).substring(2, 8);
    return `trace-${timestamp}-${random}`;
  }

  /**
   * 生成会话ID
   */
  static generateSessionId(): string {
    const { v4: uuidv4 } = require('uuid');
    return uuidv4();
  }
}

// 便捷导出
export const generateUUID = IdGenerator.generateUUID;
export const generateOrderId = IdGenerator.generateOrderId;
export const generateWithdrawalId = IdGenerator.generateWithdrawalId;
export const generateShortId = IdGenerator.generateShortId;
