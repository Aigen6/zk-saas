/**
 * 合约管理相关数据模型
 */
import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from './index';

// 企业合约配置表
export interface EnterpriseContractAttributes {
  id: string;
  enterpriseId: string;
  chainId: string;
  walletFactory: string;        // 全局钱包工厂地址
  collectorContract: string;    // 企业收集合约地址
  treasuryContract: string;     // 企业Treasury地址
  operatorAddress: string;      // 企业操作员地址
  operatorPrivateKey: string;   // 加密存储的操作员私钥
  deployedAt: Date;
  status: 'active' | 'inactive' | 'upgrading';
  createdAt?: Date;
  updatedAt?: Date;
}

export interface EnterpriseContractCreationAttributes extends Optional<EnterpriseContractAttributes, 'id' | 'createdAt' | 'updatedAt'> {}

export class EnterpriseContract extends Model<EnterpriseContractAttributes, EnterpriseContractCreationAttributes> implements EnterpriseContractAttributes {
  public id!: string;
  public enterpriseId!: string;
  public chainId!: string;
  public walletFactory!: string;
  public collectorContract!: string;
  public treasuryContract!: string;
  public operatorAddress!: string;
  public operatorPrivateKey!: string;
  public deployedAt!: Date;
  public status!: 'active' | 'inactive' | 'upgrading';
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

EnterpriseContract.init({
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  enterpriseId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  chainId: {
    type: DataTypes.STRING(10),
    allowNull: false,
  },
  walletFactory: {
    type: DataTypes.STRING(100),
    allowNull: false,
  },
  collectorContract: {
    type: DataTypes.STRING(100),
    allowNull: false,
  },
  treasuryContract: {
    type: DataTypes.STRING(100),
    allowNull: false,
  },
  operatorAddress: {
    type: DataTypes.STRING(100),
    allowNull: false,
  },
  operatorPrivateKey: {
    type: DataTypes.TEXT,
    allowNull: false, // 加密存储
  },
  deployedAt: {
    type: DataTypes.DATE,
    allowNull: false,
  },
  status: {
    type: DataTypes.ENUM('active', 'inactive', 'upgrading'),
    defaultValue: 'active',
  },
}, {
  sequelize,
  modelName: 'EnterpriseContract',
  tableName: 'enterprise_contracts',
  timestamps: true,
  indexes: [
    {
      unique: true,
      fields: ['enterpriseId', 'chainId'],
    },
  ],
});

// 全局合约配置表
export interface GlobalContractAttributes {
  id: string;
  chainId: string;
  contractType: 'wallet_factory' | 'master_operator' | 'global_monitor';
  contractAddress: string;
  deployedAt: Date;
  version: string;
  status: 'active' | 'inactive' | 'deprecated';
  createdAt?: Date;
  updatedAt?: Date;
}

export interface GlobalContractCreationAttributes extends Optional<GlobalContractAttributes, 'id' | 'createdAt' | 'updatedAt'> {}

export class GlobalContract extends Model<GlobalContractAttributes, GlobalContractCreationAttributes> implements GlobalContractAttributes {
  public id!: string;
  public chainId!: string;
  public contractType!: 'wallet_factory' | 'master_operator' | 'global_monitor';
  public contractAddress!: string;
  public deployedAt!: Date;
  public version!: string;
  public status!: 'active' | 'inactive' | 'deprecated';
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

GlobalContract.init({
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  chainId: {
    type: DataTypes.STRING(10),
    allowNull: false,
  },
  contractType: {
    type: DataTypes.ENUM('wallet_factory', 'master_operator', 'global_monitor'),
    allowNull: false,
  },
  contractAddress: {
    type: DataTypes.STRING(100),
    allowNull: false,
  },
  deployedAt: {
    type: DataTypes.DATE,
    allowNull: false,
  },
  version: {
    type: DataTypes.STRING(20),
    allowNull: false,
  },
  status: {
    type: DataTypes.ENUM('active', 'inactive', 'deprecated'),
    defaultValue: 'active',
  },
}, {
  sequelize,
  modelName: 'GlobalContract',
  tableName: 'global_contracts',
  timestamps: true,
  indexes: [
    {
      unique: true,
      fields: ['chainId', 'contractType', 'status'],
      where: {
        status: 'active'
      }
    },
  ],
});

