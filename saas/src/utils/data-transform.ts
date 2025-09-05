/**
 * 数据转换服务
 * 确保Router -> Controller -> Service -> Database 数据模型一致性
 */

import { ChainHelpers } from './chain-helpers';
import { TokenId, ChainId } from '../types';
import { WithdrawalRecordAttributes, PaymentOrderAttributes, DepositRecordAttributes, CollectionRecordAttributes } from '../models';

// 统一的状态枚举
export enum WithdrawalStatus {
  PENDING = 'pending',      // 0: 待处理
  PROCESSING = 'processing', // 1: 处理中  
  COMPLETED = 'completed',   // 2: 已完成
  FAILED = 'failed'         // 3: 失败
}

export enum OrderStatus {
  PENDING = 'pending',
  PAID = 'paid',
  EXPIRED = 'expired',
  CANCELLED = 'cancelled'
}

export enum DepositStatus {
  PENDING = 'pending',
  CONFIRMED = 'confirmed',
  FAILED = 'failed'
}

export enum CollectionStatus {
  PENDING = 'pending',
  SUCCESS = 'success',
  FAILED = 'failed'
}

// 数据转换映射表
const WITHDRAWAL_STATUS_MAP = {
  // 数据库数值 -> API字符串
  fromDb: {
    0: WithdrawalStatus.PENDING,
    1: WithdrawalStatus.PROCESSING,
    2: WithdrawalStatus.COMPLETED,
    3: WithdrawalStatus.FAILED
  },
  // API字符串 -> 数据库数值
  toDb: {
    [WithdrawalStatus.PENDING]: 0,
    [WithdrawalStatus.PROCESSING]: 1,
    [WithdrawalStatus.COMPLETED]: 2,
    [WithdrawalStatus.FAILED]: 3
  }
};

const WITHDRAWAL_STATUS_TEXT = {
  [WithdrawalStatus.PENDING]: '待处理',
  [WithdrawalStatus.PROCESSING]: '处理中',
  [WithdrawalStatus.COMPLETED]: '已完成',
  [WithdrawalStatus.FAILED]: '失败'
};

// 统一的数据转换接口
export interface ApiFieldMapping {
  apiField: string;
  dbField: string;
  transform?: (value: any) => any;
  reverseTransform?: (value: any) => any;
}

/**
 * 数据转换服务类
 */
export class DataTransformService {
  /**
   * 数据库模型转换为API响应格式
   */
  static transformDbToApi<T extends Record<string, any>>(
    dbModel: T,
    mappings: ApiFieldMapping[]
  ): Record<string, any> {
    const result: Record<string, any> = {};
    
    // 处理字段映射
    for (const mapping of mappings) {
      const dbValue = dbModel[mapping.dbField];
      if (dbValue !== undefined && dbValue !== null) {
        result[mapping.apiField] = mapping.transform ? mapping.transform(dbValue) : dbValue;
      }
    }
    
    // 复制未映射的字段
    for (const [key, value] of Object.entries(dbModel)) {
      const isMapped = mappings.some(m => m.dbField === key);
      if (!isMapped && value !== undefined && value !== null) {
        result[key] = value;
      }
    }
    
    return result;
  }

  /**
   * API请求转换为数据库模型格式
   */
  static transformApiToDb<T extends Record<string, any>>(
    apiData: T,
    mappings: ApiFieldMapping[]
  ): Record<string, any> {
    const result: Record<string, any> = {};
    
    // 处理字段映射
    for (const mapping of mappings) {
      const apiValue = apiData[mapping.apiField];
      if (apiValue !== undefined && apiValue !== null) {
        result[mapping.dbField] = mapping.reverseTransform ? mapping.reverseTransform(apiValue) : apiValue;
      }
    }
    
    // 复制未映射的字段
    for (const [key, value] of Object.entries(apiData)) {
      const isMapped = mappings.some(m => m.apiField === key);
      if (!isMapped && value !== undefined && value !== null) {
        result[key] = value;
      }
    }
    
    return result;
  }

  /**
   * 提现记录数据转换映射
   */
  static readonly WITHDRAWAL_RECORD_MAPPINGS: ApiFieldMapping[] = [
    {
      apiField: 'withdrawalId',
      dbField: 'id'
    },
    {
      apiField: 'status',
      dbField: 'status',
      transform: (dbStatus: number) => WITHDRAWAL_STATUS_MAP.fromDb[dbStatus as keyof typeof WITHDRAWAL_STATUS_MAP.fromDb],
      reverseTransform: (apiStatus: string) => WITHDRAWAL_STATUS_MAP.toDb[apiStatus as keyof typeof WITHDRAWAL_STATUS_MAP.toDb]
    },
    {
      apiField: 'statusText',
      dbField: 'status',
      transform: (dbStatus: number) => {
        const status = WITHDRAWAL_STATUS_MAP.fromDb[dbStatus as keyof typeof WITHDRAWAL_STATUS_MAP.fromDb];
        return WITHDRAWAL_STATUS_TEXT[status];
      }
    },
    {
      apiField: 'tokenSymbol',
      dbField: 'tokenId',
      transform: (tokenId: string) => ChainHelpers.getTokenSymbol(tokenId as TokenId)
    },
    {
      apiField: 'chainName',
      dbField: 'chainId',
      transform: (chainId: string) => ChainHelpers.getChainName(chainId as ChainId)
    },
    {
      apiField: 'createdAt',
      dbField: 'createdAt',
      transform: (date: Date) => date.toISOString()
    },
    {
      apiField: 'completedAt',
      dbField: 'completedAt',
      transform: (date: Date | null) => date?.toISOString() || null
    }
  ];

  /**
   * 支付订单数据转换映射
   */
  static readonly PAYMENT_ORDER_MAPPINGS: ApiFieldMapping[] = [
    {
      apiField: 'orderId',
      dbField: 'orderId'
    },
    {
      apiField: 'orderStatus',
      dbField: 'status'
    },
    {
      apiField: 'tokenSymbol',
      dbField: 'tokenId',
      transform: (tokenId: string) => ChainHelpers.getTokenSymbol(tokenId as TokenId)
    },
    {
      apiField: 'createdAt',
      dbField: 'createdAt',
      transform: (date: Date) => date.toISOString()
    },
    {
      apiField: 'expiresAt',
      dbField: 'expiresAt',
      transform: (date: Date | null) => date?.toISOString() || null
    },
    {
      apiField: 'paidAt',
      dbField: 'paidAt',
      transform: (date: Date | null) => date?.toISOString() || null
    }
  ];

  /**
   * 充值记录数据转换映射
   */
  static readonly DEPOSIT_RECORD_MAPPINGS: ApiFieldMapping[] = [
    {
      apiField: 'recordId',
      dbField: 'id',
      transform: (id: string) => `dep_${id.slice(-9)}`
    },
    {
      apiField: 'depositAddress',
      dbField: 'toAddress'
    },
    {
      apiField: 'tokenSymbol',
      dbField: 'tokenId',
      transform: (tokenId: string) => ChainHelpers.getTokenSymbol(tokenId as TokenId)
    },
    {
      apiField: 'createdAt',
      dbField: 'createdAt',
      transform: (date: Date) => date.toISOString()
    },
    {
      apiField: 'confirmedAt',
      dbField: 'confirmedAt',
      transform: (date: Date | null) => date?.toISOString() || null
    }
  ];

  /**
   * 归集记录数据转换映射
   */
  static readonly COLLECTION_RECORD_MAPPINGS: ApiFieldMapping[] = [
    {
      apiField: 'collectionId',
      dbField: 'id'
    },
    {
      apiField: 'tokenSymbol',
      dbField: 'tokenId',
      transform: (tokenId: string) => ChainHelpers.getTokenSymbol(tokenId as TokenId)
    },
    {
      apiField: 'executedAt',
      dbField: 'executedAt',
      transform: (date: Date) => date.toISOString()
    },
    {
      apiField: 'confirmedAt',
      dbField: 'confirmedAt',
      transform: (date: Date | null) => date?.toISOString() || null
    }
  ];

  /**
   * 转换提现记录为API响应格式
   */
  static transformWithdrawalToApi(dbRecord: any): any {
    return this.transformDbToApi(dbRecord, this.WITHDRAWAL_RECORD_MAPPINGS);
  }

  /**
   * 转换支付订单为API响应格式
   */
  static transformPaymentOrderToApi(dbRecord: any): any {
    const transformed = this.transformDbToApi(dbRecord, this.PAYMENT_ORDER_MAPPINGS);
    
    // 添加监听状态
    transformed.monitoringStatus = this.getMonitoringStatus(dbRecord.status);
    
    return transformed;
  }

  /**
   * 转换充值记录为API响应格式
   */
  static transformDepositRecordToApi(dbRecord: any): any {
    return this.transformDbToApi(dbRecord, this.DEPOSIT_RECORD_MAPPINGS);
  }

  /**
   * 转换归集记录为API响应格式
   */
  static transformCollectionRecordToApi(dbRecord: any): any {
    return this.transformDbToApi(dbRecord, this.COLLECTION_RECORD_MAPPINGS);
  }

  /**
   * 批量转换记录列表
   */
  static transformRecordList<T>(
    records: T[], 
    transformFn: (record: T) => any
  ): any[] {
    return records.map(transformFn);
  }

  /**
   * 获取监听状态
   */
  static getMonitoringStatus(orderStatus: string): string {
    switch (orderStatus) {
      case OrderStatus.PENDING:
        return 'active';
      case OrderStatus.PAID:
        return 'completed';
      case OrderStatus.EXPIRED:
      case OrderStatus.CANCELLED:
        return 'stopped';
      default:
        return 'unknown';
    }
  }

  /**
   * 构建标准分页响应
   */
  static buildPaginationResponse<T>(
    records: T[],
    transformFn: (record: T) => any,
    pagination: {
      page: number;
      pageSize: number;
      total: number;
    }
  ) {
    return {
      records: this.transformRecordList(records, transformFn),
      pagination: {
        page: pagination.page,
        pageSize: pagination.pageSize,
        total: pagination.total,
        totalPages: Math.ceil(pagination.total / pagination.pageSize)
      }
    };
  }

  /**
   * 构建标准API响应
   */
  static buildApiResponse<T>(
    data: T,
    message: string,
    success: boolean = true,
    errorCode?: number
  ) {
    return {
      success,
      data,
      message,
      timestamp: Date.now(),
      ...(errorCode && { errorCode })
    };
  }

  /**
   * 验证和转换区块链金额
   */
  static validateAndTransformAmount(amount: string | number): string {
    if (typeof amount === 'number') {
      // 将数字转换为字符串，避免精度丢失
      return amount.toString();
    }
    
    if (typeof amount === 'string') {
      // 验证字符串是否为有效数字
      if (!/^\d+$/.test(amount)) {
        throw new Error(`无效的金额格式: ${amount}`);
      }
      return amount;
    }
    
    throw new Error(`不支持的金额类型: ${typeof amount}`);
  }

  /**
   * 验证和转换链ID
   */
  static validateAndTransformChainId(chainId: string | number): string {
    return chainId.toString();
  }

  /**
   * 验证和转换Token ID
   */
  static validateAndTransformTokenId(tokenId: string): string {
    // 验证Token ID格式
    if (!tokenId.startsWith('0x') || tokenId.length !== 4) {
      throw new Error(`无效的Token ID格式: ${tokenId}`);
    }
    return tokenId;
  }

  /**
   * 统一日期格式转换
   */
  static transformDateToISO(date: Date | string | null | undefined): string | null {
    if (!date) return null;
    
    if (date instanceof Date) {
      return date.toISOString();
    }
    
    if (typeof date === 'string') {
      return new Date(date).toISOString();
    }
    
    return null;
  }

  /**
   * 统一布尔值转换
   */
  static transformBoolean(value: any): boolean {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'string') return value.toLowerCase() === 'true';
    if (typeof value === 'number') return value === 1;
    return false;
  }
}

/**
 * 字段映射配置
 */
export const FIELD_MAPPINGS = {
  // 提现记录字段映射
  WITHDRAWAL: {
    API_TO_DB: {
      'withdrawalId': 'id',
      'uid': 'uid',
      'targetAddress': 'targetAddress',
      'amount': 'amount',
      'chainId': 'chainId',
      'tokenId': 'tokenId',
      'orderNo': 'orderNo',
      'remark': 'remark'
    },
    DB_TO_API: {
      'id': 'withdrawalId',
      'uid': 'uid',
      'targetAddress': 'targetAddress',
      'amount': 'amount',
      'chainId': 'chainId',
      'tokenId': 'tokenId',
      'tokenSymbol': 'tokenSymbol',
      'orderNo': 'orderNo',
      'status': 'status',
      'txHash': 'txHash',
      'fee': 'fee',
      'actualAmount': 'actualAmount',
      'errorMessage': 'errorMessage',
      'remark': 'remark',
      'createdAt': 'createdAt',
      'completedAt': 'completedAt'
    }
  },
  
  // 支付订单字段映射
  ORDER: {
    API_TO_DB: {
      'orderId': 'orderId',
      'uid': 'uid',
      'orderDetails': 'orderDetails',
      'requestAmount': 'requestAmount',
      'tokenId': 'tokenId',
      'supportedChains': 'supportedChains',
      'timeoutMinutes': 'timeoutMinutes',
      'remark': 'remark'
    },
    DB_TO_API: {
      'orderId': 'orderId',
      'uid': 'uid',
      'orderDetails': 'orderDetails',
      'requestAmount': 'requestAmount',
      'tokenId': 'tokenId',
      'supportedChains': 'supportedChains',
      'status': 'orderStatus',
      'paidAmount': 'paidAmount',
      'paidChainId': 'paidChainId',
      'paidTxHash': 'paidTxHash',
      'remark': 'remark',
      'createdAt': 'createdAt',
      'expiresAt': 'expiresAt',
      'paidAt': 'paidAt'
    }
  },
  
  // 充值记录字段映射
  DEPOSIT: {
    DB_TO_API: {
      'id': 'recordId',
      'uid': 'uid',
      'tokenId': 'tokenId',
      'tokenSymbol': 'tokenSymbol',
      'chainId': 'chainId',
      'toAddress': 'depositAddress',
      'amount': 'amount',
      'txHash': 'txHash',
      'blockHeight': 'blockHeight',
      'confirmations': 'confirmations',
      'status': 'status',
      'createdAt': 'createdAt',
      'confirmedAt': 'confirmedAt'
    }
  },
  
  // 归集记录字段映射
  COLLECTION: {
    DB_TO_API: {
      'id': 'collectionId',
      'strategyId': 'strategyId',
      'tokenId': 'tokenId',
      'tokenSymbol': 'tokenSymbol',
      'chainId': 'chainId',
      'fromAddress': 'fromAddress',
      'toAddress': 'toAddress',
      'amount': 'amount',
      'fee': 'fee',
      'txHash': 'txHash',
      'status': 'status',
      'triggerReason': 'triggerReason',
      'gasUsed': 'gasUsed',
      'gasPrice': 'gasPrice',
      'blockHeight': 'blockHeight',
      'executedAt': 'executedAt',
      'confirmedAt': 'confirmedAt',
      'errorMessage': 'errorMessage'
    }
  }
};

/**
 * 专用转换函数
 */
export class SpecializedTransforms {
  /**
   * 转换提现记录（包含状态文本和符号）
   */
  static transformWithdrawalRecord(dbRecord: WithdrawalRecordAttributes) {
    const result = DataTransformService.transformDbToApi(dbRecord, DataTransformService.WITHDRAWAL_RECORD_MAPPINGS);
    
    // 添加状态文本
    const status = WITHDRAWAL_STATUS_MAP.fromDb[dbRecord.status as keyof typeof WITHDRAWAL_STATUS_MAP.fromDb];
    result.statusText = WITHDRAWAL_STATUS_TEXT[status] || '未知状态';
    
    // 添加Token符号
    result.tokenSymbol = ChainHelpers.getTokenSymbol(dbRecord.tokenId as TokenId);
    
    // 转换ID格式
    result.withdrawalId = dbRecord.id;
    
    return result;
  }

  /**
   * 转换支付订单（包含监听状态和链信息）
   */
  static transformPaymentOrder(dbRecord: PaymentOrderAttributes, userWallets?: any[]) {
    const result = DataTransformService.transformDbToApi(dbRecord, DataTransformService.PAYMENT_ORDER_MAPPINGS);
    
    // 添加Token符号
    result.tokenSymbol = ChainHelpers.getTokenSymbol(dbRecord.tokenId as TokenId);
    
    // 添加监听状态
    result.monitoringStatus = DataTransformService.getMonitoringStatus(dbRecord.status);
    
    // 如果是待支付状态且有用户钱包信息，添加支持的链信息
    if (dbRecord.status === OrderStatus.PENDING && userWallets) {
      result.supportedChains = userWallets.map(wallet => ({
        chainId: wallet.chainId,
        chainName: ChainHelpers.getChainName(wallet.chainId as ChainId),
        walletAddress: wallet.address
      }));
    }
    
    // 如果已支付，添加支付信息
    if (dbRecord.status === OrderStatus.PAID && dbRecord.paidTxHash) {
      result.paymentInfo = {
        paidAmount: dbRecord.paidAmount,
        chainId: dbRecord.paidChainId,
        chainName: ChainHelpers.getChainName(dbRecord.paidChainId as ChainId),
        txHash: dbRecord.paidTxHash,
        blockHeight: 18500000, // 模拟数据，实际应从区块链获取
        confirmations: 12,
        fromAddress: '0x9876543210987654321098765432109876543210', // 模拟数据
        toAddress: '0x1234567890123456789012345678901234567890', // 模拟数据
        paidAt: DataTransformService.transformDateToISO(dbRecord.paidAt)
      };
    }
    
    return result;
  }

  /**
   * 转换充值记录（包含记录ID格式化）
   */
  static transformDepositRecord(dbRecord: DepositRecordAttributes) {
    const result = DataTransformService.transformDbToApi(dbRecord, DataTransformService.DEPOSIT_RECORD_MAPPINGS);
    
    // 格式化记录ID
    result.recordId = `dep_${dbRecord.id.slice(-9)}`;
    
    return result;
  }

  /**
   * 转换归集记录
   */
  static transformCollectionRecord(dbRecord: CollectionRecordAttributes) {
    return DataTransformService.transformDbToApi(dbRecord, DataTransformService.COLLECTION_RECORD_MAPPINGS);
  }

  /**
   * 获取监听状态
   */
  static getMonitoringStatus(orderStatus: string): string {
    switch (orderStatus) {
      case OrderStatus.PENDING:
        return 'active';
      case OrderStatus.PAID:
        return 'completed';
      case OrderStatus.EXPIRED:
      case OrderStatus.CANCELLED:
        return 'stopped';
      default:
        return 'unknown';
    }
  }
}

/**
 * 数据验证服务
 */
export class DataValidationService {
  /**
   * 验证API请求数据
   */
  static validateApiRequest(data: any, requiredFields: string[]): { isValid: boolean; errors: string[] } {
    const errors: string[] = [];
    
    for (const field of requiredFields) {
      if (!data[field]) {
        errors.push(`缺少必需字段: ${field}`);
      }
    }
    
    // 验证金额格式
    if (data.amount && !this.isValidAmount(data.amount)) {
      errors.push(`无效的金额格式: ${data.amount}`);
    }
    
    // 验证链ID
    if (data.chainId && !this.isValidChainId(data.chainId)) {
      errors.push(`无效的链ID: ${data.chainId}`);
    }
    
    // 验证Token ID
    if (data.tokenId && !this.isValidTokenId(data.tokenId)) {
      errors.push(`无效的Token ID: ${data.tokenId}`);
    }
    
    return {
      isValid: errors.length === 0,
      errors
    };
  }

  /**
   * 验证金额格式
   */
  private static isValidAmount(amount: string): boolean {
    return /^\d+$/.test(amount) && BigInt(amount) > 0;
  }

  /**
   * 验证链ID
   */
  private static isValidChainId(chainId: string): boolean {
    const validChainIds = ['0', '60', '714', '195', '966', '9005', '9001', '614'];
    return validChainIds.includes(chainId);
  }

  /**
   * 验证Token ID
   */
  private static isValidTokenId(tokenId: string): boolean {
    return tokenId.startsWith('0x') && tokenId.length === 4;
  }
}
