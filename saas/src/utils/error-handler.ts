/**
 * 统一错误处理工具
 * 标准化错误处理模式，减少重复代码
 */
import { createLogger } from './logger';
import { ErrorCode } from '../types';

const logger = createLogger('ErrorHandler');

export interface StandardError {
  success: false;
  errorCode: ErrorCode;
  message: string;
  details?: any;
  timestamp: number;
}

export interface StandardSuccess<T = any> {
  success: true;
  data: T;
  message: string;
  timestamp: number;
}

export type ApiResponse<T = any> = StandardSuccess<T> | StandardError;

/**
 * 统一错误处理类
 */
export class ErrorHandler {
  /**
   * 创建标准错误响应
   */
  static createError(
    errorCode: ErrorCode,
    message: string,
    details?: any
  ): StandardError {
    return {
      success: false,
      errorCode,
      message,
      details,
      timestamp: Date.now()
    };
  }

  /**
   * 创建标准成功响应
   */
  static createSuccess<T>(
    data: T,
    message: string = '操作成功'
  ): StandardSuccess<T> {
    return {
      success: true,
      data,
      message,
      timestamp: Date.now()
    };
  }

  /**
   * 处理异步操作的标准模式
   */
  static async handleAsync<T>(
    operation: () => Promise<T>,
    context: string,
    errorMessage?: string
  ): Promise<{ success: boolean; data?: T; error?: string }> {
    try {
      const result = await operation();
      return {
        success: true,
        data: result
      };
    } catch (error) {
      const message = errorMessage || `${context}操作失败`;
      logger.error(`${context}失败:`, error);
      return {
        success: false,
        error: `${message}: ${(error as Error).message}`
      };
    }
  }

  /**
   * 数据库操作错误处理
   */
  static handleDatabaseError(error: any, operation: string): StandardError {
    logger.error(`数据库操作失败 (${operation}):`, error);
    
    if (error.name === 'SequelizeValidationError') {
      return this.createError(
        ErrorCode.INVALID_PARAMS,
        '数据验证失败',
        error.errors?.map((e: any) => e.message)
      );
    }
    
    if (error.name === 'SequelizeUniqueConstraintError') {
      return this.createError(
        ErrorCode.INVALID_PARAMS,
        '数据重复',
        error.fields
      );
    }
    
    return this.createError(
      ErrorCode.INTERNAL_SERVER_ERROR,
      `数据库操作失败: ${operation}`,
      error.message
    );
  }

  /**
   * 区块链操作错误处理
   */
  static handleBlockchainError(error: any, operation: string): StandardError {
    logger.error(`区块链操作失败 (${operation}):`, error);
    
    if (error.code === 'INSUFFICIENT_FUNDS') {
      return this.createError(
        ErrorCode.INSUFFICIENT_AMOUNT,
        '余额不足',
        error.message
      );
    }
    
    if (error.code === 'NETWORK_ERROR') {
      return this.createError(
        ErrorCode.INTERNAL_SERVER_ERROR,
        '网络连接失败',
        error.message
      );
    }
    
    return this.createError(
      ErrorCode.INTERNAL_SERVER_ERROR,
      `区块链操作失败: ${operation}`,
      error.message
    );
  }

  /**
   * 验证错误处理
   */
  static handleValidationError(field: string, message: string): StandardError {
    return this.createError(
      ErrorCode.INVALID_PARAMS,
      `参数验证失败: ${field}`,
      message
    );
  }

  /**
   * 权限错误处理
   */
  static handleAuthError(message: string = '认证失败'): StandardError {
    return this.createError(
      ErrorCode.UNAUTHORIZED,
      message
    );
  }

  /**
   * 业务逻辑错误处理
   */
  static handleBusinessError(
    errorCode: ErrorCode,
    message: string,
    details?: any
  ): StandardError {
    return this.createError(errorCode, message, details);
  }
}

/**
 * 装饰器：自动错误处理
 */
export function HandleErrors(context: string) {
  return function (target: any, propertyKey: string, descriptor: PropertyDescriptor) {
    const originalMethod = descriptor.value;
    
    descriptor.value = async function (...args: any[]) {
      try {
        return await originalMethod.apply(this, args);
      } catch (error) {
        logger.error(`${context}.${propertyKey} 执行失败:`, error);
        throw error;
      }
    };
    
    return descriptor;
  };
}

/**
 * 快捷方法导出
 */
export const createError = ErrorHandler.createError;
export const createSuccess = ErrorHandler.createSuccess;
export const handleAsync = ErrorHandler.handleAsync;
