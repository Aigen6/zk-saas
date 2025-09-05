/**
 * Paymaster SaaS API 类型定义
 */

// 基础类型
export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  message: string;
  timestamp: number;
  errorCode?: number;
}

export interface PaginationParams {
  page?: number;
  pageSize?: number;
}

export interface PaginationResult<T> {
  records: T[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

// 区块链相关类型 (EVM Chain ID标准)
export enum ChainId {
  BITCOIN = '0',        // BTC
  ETHEREUM = '60',      // ETH
  BSC = '97',           // BNB (BSC测试网使用97)
  TRON = '195',         // TRX
  POLYGON = '966',      // MATIC (Polygon)
  AVALANCHE = '9005',   // AVAX
  ARBITRUM = '9001',    // ARB (Arbitrum One)
  OPTIMISM = '614'      // OP (Optimism)
}

export enum TokenId {
  USDT = '0x01',
  USDC = '0x02',
  WETH = '0x03',
  WBTC = '0x04'
}

export interface TokenInfo {
  tokenId: TokenId;
  symbol: string;
  decimals: number;
  contractAddress?: string;
}

export interface ChainInfo {
  chainId: ChainId;
  chainName: string;
  type: 'EVM' | 'TRON' | 'Bitcoin';
  nativeCurrency: string;
  rpcUrl: string;
  explorerUrl: string;
}

// 企业相关类型
export interface Enterprise {
  id: string;
  name: string;
  apiKey: string;
  apiSecret: string;
  publicKey?: string;
  systemPublicKey?: string;
  systemPrivateKey?: string;
  webhookUrl?: string;
  webhookEvents: string[];
  status: 'active' | 'inactive' | 'suspended';
  createdAt: Date;
  updatedAt: Date;
}

export interface EnterpriseConfig {
  enterpriseId: string;
  apiKey: string;
  publicKeyStatus: 'active' | 'inactive';
  webhookConfig: {
    url: string;
    events: string[];
    status: 'active' | 'inactive';
  };
  systemPublicKey: {
    keyId: string;
    algorithm: string;
  };
}

// 用户钱包相关类型
export interface UserWallet {
  id: string;
  uid: string;
  enterpriseId: string;
  chainId: ChainId;
  address: string;
  privateKey: string; // 加密存储
  publicKey: string;
  status: 'active' | 'inactive';
  createdAt: Date;
  updatedAt: Date;
}

export interface AddressPool {
  chainId: ChainId;
  chainName: string;
  addressType: string;
  userWallets: {
    description: string;
    usage: string;
    totalAddresses: number;
    activeAddresses: number;
    lastGeneratedAt: string;
    autoCollectionEnabled: boolean;
  };
  depositPool: {
    poolAddress: string;
    description: string;
    usage: string;
    totalCollected: string;
    lastCollectionAt: string;
  };
  withdrawalPool: {
    poolAddress: string;
    description: string;
    usage: string;
    balance: Record<string, string>;
    lastUpdatedAt: string;
  };
  supportedTokens: TokenInfo[];
  createdAt: string;
  status: string;
}

// 充值相关类型
export interface DepositAddress {
  depositAddress: string;
  validTime: string | null;
  addressId: number;
  chainId: ChainId;
  supportedTokens: TokenInfo[];
}

// 统一的充值状态枚举
export enum DepositStatus {
  PENDING = 'pending',
  CONFIRMED = 'confirmed',
  FAILED = 'failed'
}

// API响应的充值记录接口
export interface DepositRecord {
  recordId: string;
  uid: string;
  enterpriseId: string;
  tokenId: TokenId;
  tokenSymbol: string;
  chainId: ChainId;
  chainName: string;
  depositAddress: string;
  amount: string;
  txHash: string;
  blockHeight: number;
  confirmations: number;
  status: DepositStatus;
  createdAt: string; // ISO字符串格式
  confirmedAt?: string; // ISO字符串格式
}

// 数据库的充值记录接口（与Sequelize模型对应）
export interface DepositRecordDbModel {
  id: string;
  uid: string;
  enterpriseId: string;
  walletId: string;
  tokenId: string;
  tokenSymbol: string;
  chainId: string;
  fromAddress: string;
  toAddress: string;
  amount: string;
  txHash: string;
  blockHeight?: number;
  confirmations: number;
  status: DepositStatus; // 数据库中直接使用字符串枚举
  webhookSent: boolean;
  webhookRetryCount: number;
  createdAt: Date;
  confirmedAt?: Date;
  updatedAt: Date;
}

// 提现相关类型
export interface WithdrawalRequest {
  uid: string;
  targetAddress: string;
  amount: string;
  chainId: ChainId;
  tokenId: TokenId;
  orderNo: string;
  remark?: string;
}

export interface WithdrawalResponse {
  withdrawalId: string;
  estimateAmount: string;
  requiresSecureVerification: boolean;
  securityNote: string;
}

// 统一的提现状态枚举
export enum WithdrawalStatus {
  PENDING = 'pending',      // 待处理
  PROCESSING = 'processing', // 处理中  
  COMPLETED = 'completed',   // 已完成
  FAILED = 'failed'         // 失败
}

// API响应的提现记录接口
export interface WithdrawalRecord {
  withdrawalId: string;
  uid: string;
  enterpriseId: string;
  tokenId: TokenId;
  tokenSymbol: string;
  chainId: ChainId;
  chainName: string;
  targetAddress: string;
  amount: string;
  fee: string;
  actualAmount: string;
  orderNo: string;
  txHash?: string;
  status: WithdrawalStatus;
  statusText: string;
  errorMessage?: string;
  createdAt: string; // ISO字符串格式
  completedAt?: string; // ISO字符串格式
  remark?: string;
}

// 数据库的提现记录接口（与Sequelize模型对应）
export interface WithdrawalRecordDbModel {
  id: string;
  uid: string;
  enterpriseId: string;
  tokenId: string;
  tokenSymbol: string;
  chainId: string;
  targetAddress: string;
  amount: string;
  fee: string;
  actualAmount: string;
  orderNo: string;
  txHash?: string;
  status: 0 | 1 | 2 | 3; // 数据库中使用数值
  errorMessage?: string;
  webhookSent: boolean;
  webhookRetryCount: number;
  remark?: string;
  createdAt: Date;
  completedAt?: Date;
  updatedAt: Date;
}

// 订单相关类型
export interface OrderDetails {
  title: string;
  description?: string;
  productId?: string;
  productName?: string;
  quantity?: number;
  unitPrice?: string;
}

// 统一的订单状态枚举
export enum OrderStatus {
  PENDING = 'pending',
  PAID = 'paid',
  EXPIRED = 'expired',
  CANCELLED = 'cancelled'
}

// API响应的支付订单接口
export interface PaymentOrder {
  orderId: string;
  uid: string;
  enterpriseId: string;
  orderDetails: OrderDetails;
  requestAmount: string;
  tokenId: TokenId;
  tokenSymbol: string;
  supportedChains?: Array<{
    chainId: ChainId;
    chainName: string;
    walletAddress: string;
  }>;
  timeoutMinutes: number;
  remark?: string;
  orderStatus: OrderStatus;
  monitoringStatus: 'active' | 'completed' | 'stopped';
  createdAt: string; // ISO字符串格式
  expiresAt: string; // ISO字符串格式
  paidAt?: string; // ISO字符串格式
  paymentInfo?: PaymentInfo;
}

// 数据库的支付订单接口（与Sequelize模型对应）
export interface PaymentOrderDbModel {
  id: string;
  orderId: string;
  uid: string;
  enterpriseId: string;
  orderDetails: object;
  requestAmount: string;
  tokenId: string;
  supportedChains: string[];
  timeoutMinutes: number;
  status: OrderStatus; // 数据库中直接使用字符串枚举
  paidAmount?: string;
  paidChainId?: string;
  paidTxHash?: string;
  webhookSent: boolean;
  webhookRetryCount: number;
  remark?: string;
  createdAt: Date;
  expiresAt?: Date;
  paidAt?: Date;
  updatedAt: Date;
}

export interface PaymentInfo {
  paidAmount: string;
  chainId: ChainId;
  chainName: string;
  txHash: string;
  blockHeight: number;
  confirmations: number;
  fromAddress: string;
  toAddress: string;
  paidAt: string;
}

export interface OrderStatusResponse {
  orderId: string;
  orderStatus: string;
  uid: string;
  orderDetails: OrderDetails;
  requestAmount: string;
  tokenId: TokenId;
  tokenSymbol: string;
  supportedChains?: Array<{
    chainId: ChainId;
    chainName: string;
    walletAddress: string;
  }>;
  paymentInfo?: PaymentInfo;
  createdAt: string;
  expiresAt: string;
  expiredAt?: string;
  monitoringStatus: string;
}

// 自动归集相关类型
export interface CollectionStrategy {
  strategyId?: string;
  tokenId: TokenId;
  chainId: ChainId;
  amountThreshold?: string;
  timeThreshold?: number;
  minAmount?: string;
  maxAmount?: string;
  batchSize?: string;
  priority?: number;
  enabled?: boolean;
}

export interface AutoCollectionConfig {
  configId?: string;
  enabled: boolean;
  targetAddress: string;
  strategies: CollectionStrategy[];
}

// 统一的归集状态枚举
export enum CollectionStatus {
  PENDING = 'pending',
  SUCCESS = 'success', 
  FAILED = 'failed'
}

// 统一的触发原因枚举
export enum CollectionTriggerReason {
  AMOUNT_THRESHOLD = 'amount_threshold',
  TIME_THRESHOLD = 'time_threshold', 
  MANUAL_TRIGGER = 'manual_trigger'
}

// API响应的归集记录接口
export interface CollectionRecord {
  collectionId: string;
  strategyId: string;
  enterpriseId: string;
  tokenId: TokenId;
  tokenSymbol: string;
  chainId: ChainId;
  chainName: string;
  fromAddress: string;
  toAddress: string;
  amount: string;
  fee: string;
  txHash?: string;
  status: CollectionStatus;
  triggerReason: CollectionTriggerReason;
  gasUsed?: number;
  gasPrice?: string;
  blockHeight?: number;
  executedAt: string; // ISO字符串格式
  confirmedAt?: string; // ISO字符串格式
  errorMessage?: string;
}

// 数据库的归集记录接口（与Sequelize模型对应）
export interface CollectionRecordDbModel {
  id: string;
  enterpriseId: string;
  strategyId: string;
  tokenId: string;
  tokenSymbol: string;
  chainId: string;
  fromAddress: string;
  toAddress: string;
  amount: string;
  fee: string;
  txHash: string;
  status: CollectionStatus; // 数据库中直接使用字符串枚举
  triggerReason: CollectionTriggerReason;
  gasUsed?: number;
  gasPrice?: string;
  blockHeight?: number;
  executedAt: Date;
  confirmedAt?: Date;
  errorMessage?: string;
  createdAt: Date;
  updatedAt: Date;
}

// Webhook事件类型常量
export const WEBHOOK_EVENTS = {
  DEPOSIT: 'deposit',
  WITHDRAW: 'withdraw', 
  COLLECTION: 'collection',
  ORDER_PAYMENT: 'order_payment'
} as const;

export type WebhookEventType = typeof WEBHOOK_EVENTS[keyof typeof WEBHOOK_EVENTS];

// Webhook相关类型
export interface WebhookNotification {
  uid: string;
  type: WebhookEventType;
  amount: string;
  tokenId: TokenId;
  uuid: string; // 用于去重的唯一标识
  chainId: ChainId;
  timestamp: number;
  orderNo?: string; // 仅withdraw类型
  orderId?: string; // 仅order_payment类型
  depositInfo?: {
    fromAddress: string;
    toAddress: string;
    blockHeight: number;
    confirmations: number;
    gasUsed: string;
    gasPrice: string;
  };
  withdrawInfo?: {
    requestAmount: string;
    actualAmount: string;
    fee: string;
    targetAddress: string;
    fromPool: string;
    status: string;
    blockHeight: number;
    confirmations: number;
  };
  collectionInfo?: {
    fromAddress: string;
    toAddress: string;
    triggerReason: string;
    strategyId: string;
    blockHeight: number;
    confirmations: number;
    batchId?: string;
  };
  paymentInfo?: {
    fromAddress: string;
    toAddress: string;
    blockHeight: number;
    confirmations: number;
    paidAt: string;
    orderStatus: string;
  };
  orderDetails?: OrderDetails;
}

export interface WebhookConfig {
  webhookUrl: string;
  events: string[];
  retryCount?: number;
  timeout?: number;
}

// 签名验证相关类型
export interface SignatureParams {
  timestamp: string;
  nonce: string;
  signature: string;
  apiKey: string;
}

export interface SignatureValidationResult {
  isValid: boolean;
  error?: string;
}

// 错误类型
export interface ApiError {
  code: number;
  message: string;
  details?: any;
}

export enum ErrorCode {
  // 参数错误类 (10xxx)
  INVALID_PARAMS = 10001,
  ENTERPRISE_CONFIG_NOT_FOUND = 10003,
  SERVICE_CONFIG_NOT_FOUND = 10004,
  INSUFFICIENT_AMOUNT = 10005,
  UNSUPPORTED_CHAIN = 10006,
  INVALID_TOKEN_ID = 10007,

  // 业务错误类 (20xxx)
  WITHDRAWAL_NOT_FOUND = 20001,
  INVALID_ADDRESS_FORMAT = 20002,
  ADDRESS_GENERATION_FAILED = 20003,
  ENTERPRISE_NOT_FOUND = 20004,

  // 权限错误类 (40xxx)
  UNAUTHORIZED = 40001,
  FORBIDDEN = 40003,
  ADMIN_PERMISSION_REQUIRED = 40301,

  // 系统错误类 (30xxx)
  INTERNAL_SERVER_ERROR = 30001,
  DATABASE_ERROR = 30002,
  EXTERNAL_SERVICE_ERROR = 30003
}

// 请求验证相关类型
export interface RequestValidation {
  headers: {
    'x-paymaster-apikey': string;
    'x-paymaster-timestamp': string;
    'x-paymaster-nonce': string;
    'x-paymaster-signature': string;
  };
}

// 数据库模型接口
export interface BaseModel {
  id: string;
  createdAt: Date;
  updatedAt: Date;
}

