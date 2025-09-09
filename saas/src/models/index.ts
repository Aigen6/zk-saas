/**
 * 数据库模型定义
 * 使用 Sequelize ORM
 */
import { Sequelize, DataTypes, Model, Optional } from 'sequelize';
import config from '../config';
import { createLogger } from '../utils/logger';

const logger = createLogger('Database');

// 数据库连接
logger.info('数据库连接配置:', {
  host: config.database.host,
  port: config.database.port,
  database: config.database.database,
  username: config.database.username,
});

export const sequelize = new Sequelize({
  dialect: 'postgres',
  host: config.database.host,
  port: config.database.port,
  database: config.database.database,
  username: config.database.username,
  password: config.database.password,
  ssl: config.database.ssl,
  logging: (sql) => logger.debug('SQL:', sql),
  pool: {
    max: 10,
    min: 0,
    acquire: 30000,
    idle: 10000,
  },
});

// 企业模型接口
export interface EnterpriseAttributes {
  id: string;
  name: string;
  apiKey: string;
  apiSecret: string;
  publicKey?: string;
  publicKeyName?: string;
  publicKeyUpdatedAt?: Date;
  systemPublicKey?: string;
  systemPrivateKey?: string;
  webhookUrl?: string;
  webhookEvents: string[];
  webhookRetryCount: number;
  webhookTimeout: number;
  webhookStatus?: string;
  webhookUpdatedAt?: Date;
  status: 'active' | 'inactive' | 'suspended';
  // 新增企业注册相关字段
  contactEmail?: string;
  contactPhone?: string;
  businessLicense?: string;
  description?: string;
  supportedChains?: string[];
  applicationStatus?: 'pending' | 'approved' | 'rejected';
  appliedAt?: Date;
  approvedAt?: Date;
  rejectedAt?: Date;
  approvalReason?: string;
  rejectionReason?: string;
  credentialsUpdatedAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface EnterpriseCreationAttributes extends Optional<EnterpriseAttributes, 'id' | 'createdAt' | 'updatedAt'> {}

// 企业模型
export class Enterprise extends Model<EnterpriseAttributes, EnterpriseCreationAttributes> implements EnterpriseAttributes {
  public id!: string;
  public name!: string;
  public apiKey!: string;
  public apiSecret!: string;
  public publicKey?: string;
  public publicKeyName?: string;
  public publicKeyUpdatedAt?: Date;
  public systemPublicKey?: string;
  public systemPrivateKey?: string;
  public webhookUrl?: string;
  public webhookEvents!: string[];
  public webhookRetryCount!: number;
  public webhookTimeout!: number;
  public webhookStatus?: string;
  public webhookUpdatedAt?: Date;
  public status!: 'active' | 'inactive' | 'suspended';
  // 新增企业注册相关字段
  public contactEmail?: string;
  public contactPhone?: string;
  public businessLicense?: string;
  public description?: string;
  public supportedChains?: string[];
  public applicationStatus?: 'pending' | 'approved' | 'rejected';
  public appliedAt?: Date;
  public approvedAt?: Date;
  public rejectedAt?: Date;
  public approvalReason?: string;
  public rejectionReason?: string;
  public credentialsUpdatedAt?: Date;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

Enterprise.init({
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  name: {
    type: DataTypes.STRING(200),
    allowNull: false,
  },
  apiKey: {
    type: DataTypes.STRING(100),
    allowNull: false,
    unique: true,
  },
  apiSecret: {
    type: DataTypes.STRING(100),
    allowNull: false,
  },
  publicKey: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  publicKeyName: {
    type: DataTypes.STRING(100),
    allowNull: true,
  },
  publicKeyUpdatedAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  systemPublicKey: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  systemPrivateKey: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  webhookUrl: {
    type: DataTypes.STRING(500),
    allowNull: true,
  },
  webhookEvents: {
    type: DataTypes.ARRAY(DataTypes.STRING),
    defaultValue: [],
  },
  webhookRetryCount: {
    type: DataTypes.INTEGER,
    defaultValue: 3,
  },
  webhookTimeout: {
    type: DataTypes.INTEGER,
    defaultValue: 30000,
  },
  webhookStatus: {
    type: DataTypes.STRING(20),
    allowNull: true,
  },
  webhookUpdatedAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  status: {
    type: DataTypes.ENUM('active', 'inactive', 'suspended'),
    defaultValue: 'inactive', // 默认待审核状态
  },
  // 新增企业注册相关字段
  contactEmail: {
    type: DataTypes.STRING(200),
    allowNull: true,
  },
  contactPhone: {
    type: DataTypes.STRING(50),
    allowNull: true,
  },
  businessLicense: {
    type: DataTypes.STRING(200),
    allowNull: true,
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  supportedChains: {
    type: DataTypes.ARRAY(DataTypes.STRING),
    defaultValue: ['60', '714', '195'],
  },
  applicationStatus: {
    type: DataTypes.ENUM('pending', 'approved', 'rejected'),
    defaultValue: 'pending',
  },
  appliedAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  approvedAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  rejectedAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  approvalReason: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  rejectionReason: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  credentialsUpdatedAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
}, {
  sequelize,
  modelName: 'Enterprise',
  tableName: 'enterprises',
  timestamps: true,
});

// 用户钱包模型接口
export interface UserWalletAttributes {
  id: string;
  uid: string;
  enterpriseId: string;
  chainId: string;
  address: string;
  privateKey: string; // 加密存储
  publicKey: string;
  derivationPath?: string;
  status: 'active' | 'inactive';
  balance?: string;
  lastBalanceUpdate?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface UserWalletCreationAttributes extends Optional<UserWalletAttributes, 'id' | 'createdAt' | 'updatedAt'> {}

// 用户钱包模型
export class UserWallet extends Model<UserWalletAttributes, UserWalletCreationAttributes> implements UserWalletAttributes {
  public id!: string;
  public uid!: string;
  public enterpriseId!: string;
  public chainId!: string;
  public address!: string;
  public privateKey!: string;
  public publicKey!: string;
  public derivationPath?: string;
  public status!: 'active' | 'inactive';
  public balance?: string;
  public lastBalanceUpdate?: Date;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

UserWallet.init({
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  uid: {
    type: DataTypes.STRING(100),
    allowNull: false,
  },
  enterpriseId: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: Enterprise,
      key: 'id',
    },
  },
  chainId: {
    type: DataTypes.STRING(10),
    allowNull: false,
  },
  address: {
    type: DataTypes.STRING(100),
    allowNull: false,
  },
  privateKey: {
    type: DataTypes.TEXT,
    allowNull: false,
  },
  publicKey: {
    type: DataTypes.TEXT,
    allowNull: false,
  },
  derivationPath: {
    type: DataTypes.STRING(100),
    allowNull: true,
  },
  status: {
    type: DataTypes.ENUM('active', 'inactive'),
    defaultValue: 'active',
  },
  balance: {
    type: DataTypes.STRING(100),
    defaultValue: '0',
  },
  lastBalanceUpdate: {
    type: DataTypes.DATE,
    allowNull: true,
  },
}, {
  sequelize,
  modelName: 'UserWallet',
  tableName: 'user_wallets',
  timestamps: true,
  indexes: [
    {
      unique: true,
      fields: ['uid', 'enterpriseId', 'chainId'],
    },
    {
      fields: ['enterpriseId'],
    },
    {
      fields: ['address'],
    },
  ],
});

// 充值记录模型接口
export interface DepositRecordAttributes {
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
  status: 'pending' | 'confirmed' | 'failed';
  webhookSent: boolean;
  webhookRetryCount: number;
  createdAt?: Date;
  confirmedAt?: Date;
  updatedAt?: Date;
}

export interface DepositRecordCreationAttributes extends Optional<DepositRecordAttributes, 'id' | 'createdAt' | 'updatedAt'> {}

// 充值记录模型
export class DepositRecord extends Model<DepositRecordAttributes, DepositRecordCreationAttributes> implements DepositRecordAttributes {
  public id!: string;
  public uid!: string;
  public enterpriseId!: string;
  public walletId!: string;
  public tokenId!: string;
  public tokenSymbol!: string;
  public chainId!: string;
  public fromAddress!: string;
  public toAddress!: string;
  public amount!: string;
  public txHash!: string;
  public blockHeight?: number;
  public confirmations!: number;
  public status!: 'pending' | 'confirmed' | 'failed';
  public webhookSent!: boolean;
  public webhookRetryCount!: number;
  public readonly createdAt!: Date;
  public confirmedAt?: Date;
  public readonly updatedAt!: Date;
}

DepositRecord.init({
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  uid: {
    type: DataTypes.STRING(100),
    allowNull: false,
  },
  enterpriseId: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: Enterprise,
      key: 'id',
    },
  },
  walletId: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: UserWallet,
      key: 'id',
    },
  },
  tokenId: {
    type: DataTypes.STRING(10),
    allowNull: false,
  },
  tokenSymbol: {
    type: DataTypes.STRING(20),
    allowNull: false,
  },
  chainId: {
    type: DataTypes.STRING(10),
    allowNull: false,
  },
  fromAddress: {
    type: DataTypes.STRING(100),
    allowNull: false,
  },
  toAddress: {
    type: DataTypes.STRING(100),
    allowNull: false,
  },
  amount: {
    type: DataTypes.STRING(100),
    allowNull: false,
  },
  txHash: {
    type: DataTypes.STRING(100),
    allowNull: false,
    unique: true,
  },
  blockHeight: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  confirmations: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  status: {
    type: DataTypes.ENUM('pending', 'confirmed', 'failed'),
    defaultValue: 'pending',
  },
  webhookSent: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  webhookRetryCount: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  confirmedAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
}, {
  sequelize,
  modelName: 'DepositRecord',
  tableName: 'deposit_records',
  timestamps: true,
  indexes: [
    {
      fields: ['enterpriseId'],
    },
    {
      fields: ['uid'],
    },
    {
      fields: ['txHash'],
    },
    {
      fields: ['status'],
    },
  ],
});

// 提现记录模型接口
export interface WithdrawalRecordAttributes {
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
  status: 0 | 1 | 2 | 3; // 0: 待处理, 1: 处理中, 2: 已完成, 3: 失败
  errorMessage?: string;
  webhookSent: boolean;
  webhookRetryCount: number;
  remark?: string;
  createdAt?: Date;
  completedAt?: Date;
  updatedAt?: Date;
}

export interface WithdrawalRecordCreationAttributes extends Optional<WithdrawalRecordAttributes, 'id' | 'createdAt' | 'updatedAt'> {}

// 提现记录模型
export class WithdrawalRecord extends Model<WithdrawalRecordAttributes, WithdrawalRecordCreationAttributes> implements WithdrawalRecordAttributes {
  public id!: string;
  public uid!: string;
  public enterpriseId!: string;
  public tokenId!: string;
  public tokenSymbol!: string;
  public chainId!: string;
  public targetAddress!: string;
  public amount!: string;
  public fee!: string;
  public actualAmount!: string;
  public orderNo!: string;
  public txHash?: string;
  public status!: 0 | 1 | 2 | 3;
  public errorMessage?: string;
  public webhookSent!: boolean;
  public webhookRetryCount!: number;
  public remark?: string;
  public readonly createdAt!: Date;
  public completedAt?: Date;
  public readonly updatedAt!: Date;
}

WithdrawalRecord.init({
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  uid: {
    type: DataTypes.STRING(100),
    allowNull: false,
  },
  enterpriseId: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: Enterprise,
      key: 'id',
    },
  },
  tokenId: {
    type: DataTypes.STRING(10),
    allowNull: false,
  },
  tokenSymbol: {
    type: DataTypes.STRING(20),
    allowNull: false,
  },
  chainId: {
    type: DataTypes.STRING(10),
    allowNull: false,
  },
  targetAddress: {
    type: DataTypes.STRING(100),
    allowNull: false,
  },
  amount: {
    type: DataTypes.STRING(100),
    allowNull: false,
  },
  fee: {
    type: DataTypes.STRING(100),
    allowNull: false,
  },
  actualAmount: {
    type: DataTypes.STRING(100),
    allowNull: false,
  },
  orderNo: {
    type: DataTypes.STRING(100),
    allowNull: false,
  },
  txHash: {
    type: DataTypes.STRING(100),
    allowNull: true,
  },
  status: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  errorMessage: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  webhookSent: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  webhookRetryCount: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  remark: {
    type: DataTypes.STRING(500),
    allowNull: true,
  },
  completedAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
}, {
  sequelize,
  modelName: 'WithdrawalRecord',
  tableName: 'withdrawal_records',
  timestamps: true,
  indexes: [
    {
      fields: ['enterpriseId'],
    },
    {
      fields: ['uid'],
    },
    {
      fields: ['orderNo'],
    },
    {
      fields: ['status'],
    },
  ],
});

// 支付订单模型接口
export interface PaymentOrderAttributes {
  id: string;
  orderId: string;
  uid: string;
  enterpriseId: string;
  orderDetails: object;
  requestAmount: string;
  tokenId: string;
  supportedChains: string[];
  timeoutMinutes: number;
  status: 'pending' | 'paid' | 'expired' | 'cancelled';
  paidAmount?: string;
  paidChainId?: string;
  paidTxHash?: string;
  webhookSent: boolean;
  webhookRetryCount: number;
  remark?: string;
  createdAt?: Date;
  expiresAt?: Date;
  paidAt?: Date;
  updatedAt?: Date;
}

export interface PaymentOrderCreationAttributes extends Optional<PaymentOrderAttributes, 'id' | 'createdAt' | 'updatedAt'> {}

// 支付订单模型
export class PaymentOrder extends Model<PaymentOrderAttributes, PaymentOrderCreationAttributes> implements PaymentOrderAttributes {
  public id!: string;
  public orderId!: string;
  public uid!: string;
  public enterpriseId!: string;
  public orderDetails!: object;
  public requestAmount!: string;
  public tokenId!: string;
  public supportedChains!: string[];
  public timeoutMinutes!: number;
  public status!: 'pending' | 'paid' | 'expired' | 'cancelled';
  public paidAmount?: string;
  public paidChainId?: string;
  public paidTxHash?: string;
  public webhookSent!: boolean;
  public webhookRetryCount!: number;
  public remark?: string;
  public readonly createdAt!: Date;
  public expiresAt?: Date;
  public paidAt?: Date;
  public readonly updatedAt!: Date;
}

PaymentOrder.init({
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  orderId: {
    type: DataTypes.STRING(100),
    allowNull: false,
  },
  uid: {
    type: DataTypes.STRING(100),
    allowNull: false,
  },
  enterpriseId: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: Enterprise,
      key: 'id',
    },
  },
  orderDetails: {
    type: DataTypes.JSONB,
    allowNull: false,
  },
  requestAmount: {
    type: DataTypes.STRING(100),
    allowNull: false,
  },
  tokenId: {
    type: DataTypes.STRING(10),
    allowNull: false,
  },
  supportedChains: {
    type: DataTypes.ARRAY(DataTypes.STRING),
    allowNull: false,
  },
  timeoutMinutes: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
  status: {
    type: DataTypes.ENUM('pending', 'paid', 'expired', 'cancelled'),
    defaultValue: 'pending',
  },
  paidAmount: {
    type: DataTypes.STRING(100),
    allowNull: true,
  },
  paidChainId: {
    type: DataTypes.STRING(10),
    allowNull: true,
  },
  paidTxHash: {
    type: DataTypes.STRING(100),
    allowNull: true,
  },
  webhookSent: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  webhookRetryCount: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  remark: {
    type: DataTypes.STRING(500),
    allowNull: true,
  },
  expiresAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  paidAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
}, {
  sequelize,
  modelName: 'PaymentOrder',
  tableName: 'payment_orders',
  timestamps: true,
  indexes: [
    {
      unique: true,
      fields: ['orderId', 'enterpriseId'],
    },
    {
      fields: ['enterpriseId'],
    },
    {
      fields: ['uid'],
    },
    {
      fields: ['status'],
    },
  ],
});

// 自动归集配置模型接口
export interface AutoCollectionConfigAttributes {
  id: string;
  enterpriseId: string;
  enabled: boolean;
  targetAddress: string;
  targetAddressStatus: 'verified' | 'pending_signature' | 'rejected';
  salt?: string;
  blockchainSignature?: string;
  approvedBy?: string;
  approvedAt?: Date;
  rejectedBy?: string;
  rejectedAt?: Date;
  rejectionReason?: string;
  strategies: object[];
  createdAt?: Date;
  updatedAt?: Date;
}

export interface AutoCollectionConfigCreationAttributes extends Optional<AutoCollectionConfigAttributes, 'id' | 'createdAt' | 'updatedAt'> {}

// 自动归集配置模型
export class AutoCollectionConfig extends Model<AutoCollectionConfigAttributes, AutoCollectionConfigCreationAttributes> implements AutoCollectionConfigAttributes {
  public id!: string;
  public enterpriseId!: string;
  public enabled!: boolean;
  public targetAddress!: string;
  public targetAddressStatus!: 'verified' | 'pending_signature' | 'rejected';
  public salt?: string;
  public blockchainSignature?: string;
  public approvedBy?: string;
  public approvedAt?: Date;
  public rejectedBy?: string;
  public rejectedAt?: Date;
  public rejectionReason?: string;
  public strategies!: object[];
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

AutoCollectionConfig.init({
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  enterpriseId: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: Enterprise,
      key: 'id',
    },
  },
  enabled: {
    type: DataTypes.BOOLEAN,
    defaultValue: true,
  },
  targetAddress: {
    type: DataTypes.STRING(100),
    allowNull: false,
  },
  targetAddressStatus: {
    type: DataTypes.ENUM('verified', 'pending_signature', 'rejected'),
    defaultValue: 'verified', // 默认已验证，新地址时设为pending_signature
  },
  salt: {
    type: DataTypes.STRING(100),
    allowNull: true,
  },
  blockchainSignature: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  approvedBy: {
    type: DataTypes.UUID,
    allowNull: true,
    references: {
      model: 'admin_users',
      key: 'id',
    },
  },
  approvedAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  rejectedBy: {
    type: DataTypes.UUID,
    allowNull: true,
    references: {
      model: 'admin_users',
      key: 'id',
    },
  },
  rejectedAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  rejectionReason: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  strategies: {
    type: DataTypes.JSONB,
    defaultValue: [],
  },
}, {
  sequelize,
  modelName: 'AutoCollectionConfig',
  tableName: 'auto_collection_configs',
  timestamps: true,
  indexes: [
    {
      unique: true,
      fields: ['enterpriseId'],
    },
  ],
});

// 设置关联关系
Enterprise.hasMany(UserWallet, { foreignKey: 'enterpriseId', as: 'userWallets' });
UserWallet.belongsTo(Enterprise, { foreignKey: 'enterpriseId', as: 'enterprise' });

Enterprise.hasMany(DepositRecord, { foreignKey: 'enterpriseId', as: 'depositRecords' });
DepositRecord.belongsTo(Enterprise, { foreignKey: 'enterpriseId', as: 'enterprise' });

UserWallet.hasMany(DepositRecord, { foreignKey: 'walletId', as: 'depositRecords' });
DepositRecord.belongsTo(UserWallet, { foreignKey: 'walletId', as: 'wallet' });

Enterprise.hasMany(WithdrawalRecord, { foreignKey: 'enterpriseId', as: 'withdrawalRecords' });
WithdrawalRecord.belongsTo(Enterprise, { foreignKey: 'enterpriseId', as: 'enterprise' });

Enterprise.hasMany(PaymentOrder, { foreignKey: 'enterpriseId', as: 'paymentOrders' });
PaymentOrder.belongsTo(Enterprise, { foreignKey: 'enterpriseId', as: 'enterprise' });

Enterprise.hasOne(AutoCollectionConfig, { foreignKey: 'enterpriseId', as: 'collectionConfig' });
AutoCollectionConfig.belongsTo(Enterprise, { foreignKey: 'enterpriseId', as: 'enterprise' });

// 注意：AutoCollectionConfig与AdminUser的关联关系将在AdminUser定义完成后设置

// 管理员模型接口
export interface AdminUserAttributes {
  id: string;
  username: string;
  passwordHash: string;
  email: string;
  role: 'super_admin' | 'address_approver' | 'read_only_admin';
  status: 'active' | 'inactive' | 'suspended';
  lastLoginAt?: Date;
  loginCount: number;
  createdBy?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface AdminUserCreationAttributes extends Optional<AdminUserAttributes, 'id' | 'createdAt' | 'updatedAt'> {}

// 管理员模型
export class AdminUser extends Model<AdminUserAttributes, AdminUserCreationAttributes> implements AdminUserAttributes {
  public id!: string;
  public username!: string;
  public passwordHash!: string;
  public email!: string;
  public role!: 'super_admin' | 'address_approver' | 'read_only_admin';
  public status!: 'active' | 'inactive' | 'suspended';
  public lastLoginAt?: Date;
  public loginCount!: number;
  public createdBy?: string;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

AdminUser.init({
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  username: {
    type: DataTypes.STRING(50),
    allowNull: false,
    unique: true,
  },
  passwordHash: {
    type: DataTypes.STRING(255),
    allowNull: false,
  },
  email: {
    type: DataTypes.STRING(200),
    allowNull: false,
    unique: true,
  },
  role: {
    type: DataTypes.ENUM('super_admin', 'address_approver', 'read_only_admin'),
    allowNull: false,
  },
  status: {
    type: DataTypes.ENUM('active', 'inactive', 'suspended'),
    defaultValue: 'active',
  },
  lastLoginAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  loginCount: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  createdBy: {
    type: DataTypes.UUID,
    allowNull: true,
    references: {
      model: 'admin_users',
      key: 'id',
    },
  },
}, {
  sequelize,
  modelName: 'AdminUser',
  tableName: 'admin_users',
  timestamps: true,
  indexes: [
    {
      fields: ['username'],
    },
    {
      fields: ['email'],
    },
    {
      fields: ['role'],
    },
    {
      fields: ['status'],
    },
  ],
});

// 管理员会话模型接口
export interface AdminSessionAttributes {
  id: string;
  adminId: string;
  token: string;
  refreshToken: string;
  ipAddress: string;
  userAgent: string;
  expiresAt: Date;
  refreshExpiresAt: Date;
  isActive: boolean;
  lastAccessAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface AdminSessionCreationAttributes extends Optional<AdminSessionAttributes, 'id' | 'createdAt' | 'updatedAt'> {}

// 管理员会话模型
export class AdminSession extends Model<AdminSessionAttributes, AdminSessionCreationAttributes> implements AdminSessionAttributes {
  public id!: string;
  public adminId!: string;
  public token!: string;
  public refreshToken!: string;
  public ipAddress!: string;
  public userAgent!: string;
  public expiresAt!: Date;
  public refreshExpiresAt!: Date;
  public isActive!: boolean;
  public lastAccessAt?: Date;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

AdminSession.init({
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  adminId: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: AdminUser,
      key: 'id',
    },
  },
  token: {
    type: DataTypes.STRING(500),
    allowNull: false,
    unique: true,
  },
  refreshToken: {
    type: DataTypes.STRING(500),
    allowNull: false,
    unique: true,
  },
  ipAddress: {
    type: DataTypes.STRING(45),
    allowNull: false,
  },
  userAgent: {
    type: DataTypes.TEXT,
    allowNull: false,
  },
  expiresAt: {
    type: DataTypes.DATE,
    allowNull: false,
  },
  refreshExpiresAt: {
    type: DataTypes.DATE,
    allowNull: false,
  },
  isActive: {
    type: DataTypes.BOOLEAN,
    defaultValue: true,
  },
  lastAccessAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
}, {
  sequelize,
  modelName: 'AdminSession',
  tableName: 'admin_sessions',
  timestamps: true,
  indexes: [
    {
      fields: ['adminId'],
    },
    {
      fields: ['token'],
    },
    {
      fields: ['refreshToken'],
    },
    {
      fields: ['expiresAt'],
    },
    {
      fields: ['isActive'],
    },
  ],
});

// 管理员操作日志模型接口
export interface AdminOperationLogAttributes {
  id: string;
  adminId: string;
  action: string;
  resource: string;
  resourceId?: string;
  details: object;
  ipAddress: string;
  userAgent: string;
  success: boolean;
  errorMessage?: string;
  createdAt?: Date;
}

export interface AdminOperationLogCreationAttributes extends Optional<AdminOperationLogAttributes, 'id' | 'createdAt'> {}

// 管理员操作日志模型
export class AdminOperationLog extends Model<AdminOperationLogAttributes, AdminOperationLogCreationAttributes> implements AdminOperationLogAttributes {
  public id!: string;
  public adminId!: string;
  public action!: string;
  public resource!: string;
  public resourceId?: string;
  public details!: object;
  public ipAddress!: string;
  public userAgent!: string;
  public success!: boolean;
  public errorMessage?: string;
  public readonly createdAt!: Date;
}

AdminOperationLog.init({
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  adminId: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: AdminUser,
      key: 'id',
    },
  },
  action: {
    type: DataTypes.STRING(100),
    allowNull: false,
  },
  resource: {
    type: DataTypes.STRING(100),
    allowNull: false,
  },
  resourceId: {
    type: DataTypes.STRING(100),
    allowNull: true,
  },
  details: {
    type: DataTypes.JSONB,
    defaultValue: {},
  },
  ipAddress: {
    type: DataTypes.STRING(45),
    allowNull: false,
  },
  userAgent: {
    type: DataTypes.TEXT,
    allowNull: false,
  },
  success: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
  },
  errorMessage: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
}, {
  sequelize,
  modelName: 'AdminOperationLog',
  tableName: 'admin_operation_logs',
  timestamps: true,
  updatedAt: false, // 日志表不需要更新时间
  indexes: [
    {
      fields: ['adminId'],
    },
    {
      fields: ['action'],
    },
    {
      fields: ['resource'],
    },
    {
      fields: ['success'],
    },
    {
      fields: ['createdAt'],
    },
  ],
});

// 企业配置审计日志模型接口
export interface EnterpriseAuditLogAttributes {
  id: string;
  enterpriseId: string;
  operatorType: 'enterprise' | 'admin';
  operatorId: string; // 企业ID或管理员ID
  operatorName: string;
  action: string;
  resource: string;
  resourceId?: string;
  oldValues?: object;
  newValues?: object;
  changesSummary: string;
  ipAddress: string;
  userAgent: string;
  success: boolean;
  errorMessage?: string;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  createdAt?: Date;
}

export interface EnterpriseAuditLogCreationAttributes extends Optional<EnterpriseAuditLogAttributes, 'id' | 'createdAt'> {}

// 企业配置审计日志模型
export class EnterpriseAuditLog extends Model<EnterpriseAuditLogAttributes, EnterpriseAuditLogCreationAttributes> implements EnterpriseAuditLogAttributes {
  public id!: string;
  public enterpriseId!: string;
  public operatorType!: 'enterprise' | 'admin';
  public operatorId!: string;
  public operatorName!: string;
  public action!: string;
  public resource!: string;
  public resourceId?: string;
  public oldValues?: object;
  public newValues?: object;
  public changesSummary!: string;
  public ipAddress!: string;
  public userAgent!: string;
  public success!: boolean;
  public errorMessage?: string;
  public riskLevel!: 'low' | 'medium' | 'high' | 'critical';
  public readonly createdAt!: Date;
}

EnterpriseAuditLog.init({
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  enterpriseId: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: Enterprise,
      key: 'id',
    },
  },
  operatorType: {
    type: DataTypes.ENUM('enterprise', 'admin'),
    allowNull: false,
  },
  operatorId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  operatorName: {
    type: DataTypes.STRING(200),
    allowNull: false,
  },
  action: {
    type: DataTypes.STRING(100),
    allowNull: false,
  },
  resource: {
    type: DataTypes.STRING(100),
    allowNull: false,
  },
  resourceId: {
    type: DataTypes.STRING(100),
    allowNull: true,
  },
  oldValues: {
    type: DataTypes.JSONB,
    allowNull: true,
  },
  newValues: {
    type: DataTypes.JSONB,
    allowNull: true,
  },
  changesSummary: {
    type: DataTypes.TEXT,
    allowNull: false,
  },
  ipAddress: {
    type: DataTypes.STRING(45),
    allowNull: false,
  },
  userAgent: {
    type: DataTypes.TEXT,
    allowNull: false,
  },
  success: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
  },
  errorMessage: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  riskLevel: {
    type: DataTypes.ENUM('low', 'medium', 'high', 'critical'),
    allowNull: false,
  },
}, {
  sequelize,
  modelName: 'EnterpriseAuditLog',
  tableName: 'enterprise_audit_logs',
  timestamps: true,
  updatedAt: false, // 审计日志不需要更新时间
  indexes: [
    {
      fields: ['enterpriseId'],
    },
    {
      fields: ['operatorId'],
    },
    {
      fields: ['action'],
    },
    {
      fields: ['resource'],
    },
    {
      fields: ['riskLevel'],
    },
    {
      fields: ['success'],
    },
    {
      fields: ['createdAt'],
    },
  ],
});

// 归集记录模型接口
export interface CollectionRecordAttributes {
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
  status: 'pending' | 'success' | 'failed';
  triggerReason: 'amount_threshold' | 'time_threshold' | 'manual_trigger';
  gasUsed?: number;
  gasPrice?: string;
  blockHeight?: number;
  executedAt: Date;
  confirmedAt?: Date;
  errorMessage?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface CollectionRecordCreationAttributes extends Optional<CollectionRecordAttributes, 'id' | 'createdAt' | 'updatedAt'> {}

// 归集记录模型
export class CollectionRecord extends Model<CollectionRecordAttributes, CollectionRecordCreationAttributes> implements CollectionRecordAttributes {
  public id!: string;
  public enterpriseId!: string;
  public strategyId!: string;
  public tokenId!: string;
  public tokenSymbol!: string;
  public chainId!: string;
  public fromAddress!: string;
  public toAddress!: string;
  public amount!: string;
  public fee!: string;
  public txHash!: string;
  public status!: 'pending' | 'success' | 'failed';
  public triggerReason!: 'amount_threshold' | 'time_threshold' | 'manual_trigger';
  public gasUsed?: number;
  public gasPrice?: string;
  public blockHeight?: number;
  public executedAt!: Date;
  public confirmedAt?: Date;
  public errorMessage?: string;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

CollectionRecord.init({
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  enterpriseId: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: Enterprise,
      key: 'id',
    },
  },
  strategyId: {
    type: DataTypes.STRING(100),
    allowNull: false,
  },
  tokenId: {
    type: DataTypes.STRING(10),
    allowNull: false,
  },
  tokenSymbol: {
    type: DataTypes.STRING(20),
    allowNull: false,
  },
  chainId: {
    type: DataTypes.STRING(10),
    allowNull: false,
  },
  fromAddress: {
    type: DataTypes.STRING(100),
    allowNull: false,
  },
  toAddress: {
    type: DataTypes.STRING(100),
    allowNull: false,
  },
  amount: {
    type: DataTypes.STRING(100),
    allowNull: false,
  },
  fee: {
    type: DataTypes.STRING(100),
    allowNull: false,
  },
  txHash: {
    type: DataTypes.STRING(100),
    allowNull: false,
    unique: true,
  },
  status: {
    type: DataTypes.ENUM('pending', 'success', 'failed'),
    defaultValue: 'pending',
  },
  triggerReason: {
    type: DataTypes.ENUM('amount_threshold', 'time_threshold', 'manual_trigger'),
    allowNull: false,
  },
  gasUsed: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  gasPrice: {
    type: DataTypes.STRING(100),
    allowNull: true,
  },
  blockHeight: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  executedAt: {
    type: DataTypes.DATE,
    allowNull: false,
  },
  confirmedAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  errorMessage: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
}, {
  sequelize,
  modelName: 'CollectionRecord',
  tableName: 'collection_records',
  timestamps: true,
  indexes: [
    {
      fields: ['enterpriseId'],
    },
    {
      fields: ['txHash'],
    },
    {
      fields: ['status'],
    },
    {
      fields: ['chainId'],
    },
    {
      fields: ['tokenId'],
    },
    {
      fields: ['executedAt'],
    },
  ],
});

// 企业余额模型接口
export interface EnterpriseBalanceAttributes {
  id: string;
  enterpriseId: string;
  chainId: string;
  tokenId: string;
  tokenSymbol: string;
  totalBalance: string;
  availableBalance: string;
  lockedBalance: string;
  transferThreshold: string;
  minThreshold: string;
  lastTransferAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface EnterpriseBalanceCreationAttributes extends Optional<EnterpriseBalanceAttributes, 'id' | 'createdAt' | 'updatedAt'> {}

// 企业余额模型
export class EnterpriseBalance extends Model<EnterpriseBalanceAttributes, EnterpriseBalanceCreationAttributes> implements EnterpriseBalanceAttributes {
  public id!: string;
  public enterpriseId!: string;
  public chainId!: string;
  public tokenId!: string;
  public tokenSymbol!: string;
  public totalBalance!: string;
  public availableBalance!: string;
  public lockedBalance!: string;
  public transferThreshold!: string;
  public minThreshold!: string;
  public lastTransferAt?: Date;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

EnterpriseBalance.init({
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  enterpriseId: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: Enterprise,
      key: 'id',
    },
  },
  chainId: {
    type: DataTypes.STRING(10),
    allowNull: false,
  },
  tokenId: {
    type: DataTypes.STRING(10),
    allowNull: false,
  },
  tokenSymbol: {
    type: DataTypes.STRING(20),
    allowNull: false,
  },
  totalBalance: {
    type: DataTypes.STRING(100),
    allowNull: false,
    defaultValue: '0',
  },
  availableBalance: {
    type: DataTypes.STRING(100),
    allowNull: false,
    defaultValue: '0',
  },
  lockedBalance: {
    type: DataTypes.STRING(100),
    allowNull: false,
    defaultValue: '0',
  },
  transferThreshold: {
    type: DataTypes.STRING(100),
    allowNull: false,
    defaultValue: '10000000000000000000000', // 10,000 USDT
  },
  minThreshold: {
    type: DataTypes.STRING(100),
    allowNull: false,
    defaultValue: '100000000000000000000', // 100 USDT
  },
  lastTransferAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
}, {
  sequelize,
  modelName: 'EnterpriseBalance',
  tableName: 'enterprise_balances',
  timestamps: true,
  indexes: [
    {
      unique: true,
      fields: ['enterpriseId', 'chainId', 'tokenId'],
    },
    {
      fields: ['enterpriseId'],
    },
    {
      fields: ['chainId'],
    },
    {
      fields: ['tokenId'],
    },
  ],
});

// 转账订单模型接口
export interface TransferOrderAttributes {
  id: string;
  enterpriseId: string;
  chainId: string;
  tokenId: string;
  tokenSymbol: string;
  targetAddress: string;
  transferAmount: string;
  zkpayCheckbookId?: string;
  zkpayCheckId?: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  errorMessage?: string;
  webhookStatus: 'pending' | 'sent' | 'failed';
  webhookRetryCount: number;
  webhookSentAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface TransferOrderCreationAttributes extends Optional<TransferOrderAttributes, 'id' | 'createdAt' | 'updatedAt'> {}

// 转账订单模型
export class TransferOrder extends Model<TransferOrderAttributes, TransferOrderCreationAttributes> implements TransferOrderAttributes {
  public id!: string;
  public enterpriseId!: string;
  public chainId!: string;
  public tokenId!: string;
  public tokenSymbol!: string;
  public targetAddress!: string;
  public transferAmount!: string;
  public zkpayCheckbookId?: string;
  public zkpayCheckId?: string;
  public status!: 'pending' | 'processing' | 'completed' | 'failed';
  public errorMessage?: string;
  public webhookStatus!: 'pending' | 'sent' | 'failed';
  public webhookRetryCount!: number;
  public webhookSentAt?: Date;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

TransferOrder.init({
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  enterpriseId: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: Enterprise,
      key: 'id',
    },
  },
  chainId: {
    type: DataTypes.STRING(10),
    allowNull: false,
  },
  tokenId: {
    type: DataTypes.STRING(10),
    allowNull: false,
  },
  tokenSymbol: {
    type: DataTypes.STRING(20),
    allowNull: false,
  },
  targetAddress: {
    type: DataTypes.STRING(100),
    allowNull: false,
  },
  transferAmount: {
    type: DataTypes.STRING(100),
    allowNull: false,
  },
  zkpayCheckbookId: {
    type: DataTypes.STRING(100),
    allowNull: true,
  },
  zkpayCheckId: {
    type: DataTypes.STRING(100),
    allowNull: true,
  },
  status: {
    type: DataTypes.ENUM('pending', 'processing', 'completed', 'failed'),
    defaultValue: 'pending',
  },
  errorMessage: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  webhookStatus: {
    type: DataTypes.ENUM('pending', 'sent', 'failed'),
    defaultValue: 'pending',
  },
  webhookRetryCount: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  webhookSentAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
}, {
  sequelize,
  modelName: 'TransferOrder',
  tableName: 'transfer_orders',
  timestamps: true,
  indexes: [
    {
      fields: ['enterpriseId'],
    },
    {
      fields: ['status'],
    },
    {
      fields: ['webhookStatus'],
    },
    {
      fields: ['chainId'],
    },
    {
      fields: ['tokenId'],
    },
    {
      fields: ['createdAt'],
    },
  ],
});

// 注意：SecureAddressConfig和TransferVerificationRecord模型已被简化，相关功能集成到AutoCollectionConfig中

// 设置管理员模型关联关系
AdminUser.hasMany(AdminSession, { foreignKey: 'adminId', as: 'sessions' });
AdminSession.belongsTo(AdminUser, { foreignKey: 'adminId', as: 'admin' });

AdminUser.hasMany(AdminOperationLog, { foreignKey: 'adminId', as: 'operationLogs' });
AdminOperationLog.belongsTo(AdminUser, { foreignKey: 'adminId', as: 'admin' });

// 管理员创建关系（自引用）
AdminUser.hasMany(AdminUser, { foreignKey: 'createdBy', as: 'createdUsers' });
AdminUser.belongsTo(AdminUser, { foreignKey: 'createdBy', as: 'creator' });

// AutoCollectionConfig与AdminUser的关联关系
AutoCollectionConfig.belongsTo(AdminUser, { foreignKey: 'approvedBy', as: 'approver' });
AutoCollectionConfig.belongsTo(AdminUser, { foreignKey: 'rejectedBy', as: 'rejector' });
AdminUser.hasMany(AutoCollectionConfig, { foreignKey: 'approvedBy', as: 'approvedConfigs' });
AdminUser.hasMany(AutoCollectionConfig, { foreignKey: 'rejectedBy', as: 'rejectedConfigs' });

// 设置企业审计日志关联关系
Enterprise.hasMany(EnterpriseAuditLog, { foreignKey: 'enterpriseId', as: 'auditLogs' });
EnterpriseAuditLog.belongsTo(Enterprise, { foreignKey: 'enterpriseId', as: 'enterprise' });

// 设置归集记录关联关系
Enterprise.hasMany(CollectionRecord, { foreignKey: 'enterpriseId', as: 'collectionRecords' });
CollectionRecord.belongsTo(Enterprise, { foreignKey: 'enterpriseId', as: 'enterprise' });

// 设置企业余额关联关系
Enterprise.hasMany(EnterpriseBalance, { foreignKey: 'enterpriseId', as: 'balances' });
EnterpriseBalance.belongsTo(Enterprise, { foreignKey: 'enterpriseId', as: 'enterprise' });

// 设置转账订单关联关系
Enterprise.hasMany(TransferOrder, { foreignKey: 'enterpriseId', as: 'transferOrders' });
TransferOrder.belongsTo(Enterprise, { foreignKey: 'enterpriseId', as: 'enterprise' });

// 导出所有模型
export const models = {
  Enterprise,
  UserWallet,
  DepositRecord,
  WithdrawalRecord,
  PaymentOrder,
  AutoCollectionConfig,
  AdminUser,
  AdminSession,
  AdminOperationLog,
  EnterpriseAuditLog,
  CollectionRecord,
  EnterpriseBalance,
  TransferOrder,
};

// 数据库初始化
export async function initializeDatabase() {
  try {
    await sequelize.authenticate();
    logger.info('数据库连接成功');

    // 测试查询确认连接正确
    const result = await sequelize.query('SELECT current_database(), current_user;', { type: 'SELECT' });
    logger.info('当前数据库连接信息:', result[0]);

    // 同步数据库结构（所有环境）
    // 使用 alter: true 确保现有数据不丢失，同时更新表结构
    await sequelize.sync({ alter: true });
    logger.info('数据库结构同步完成');

    // 输出现有的表信息
    const tables = await sequelize.getQueryInterface().showAllTables();
    logger.info('现有数据库表:', tables);

    // 测试admin_users表是否存在
    try {
      const adminUsersCount = await sequelize.query('SELECT COUNT(*) FROM admin_users;', { type: 'SELECT' });
      logger.info('admin_users表记录数:', adminUsersCount[0]);
    } catch (error) {
      logger.error('查询admin_users表失败:', error);
    }
  } catch (error) {
    logger.error('数据库初始化失败:', error);
    throw error;
  }
}

// 导出所有模型类型以便其他文件导入
// 导出合约模型
export { EnterpriseContract, GlobalContract } from './contracts';

export default sequelize;
