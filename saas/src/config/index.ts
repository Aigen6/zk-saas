/**
 * 配置管理
 */
import dotenv from 'dotenv';
import path from 'path';

// 加载环境变量
dotenv.config();

export interface DatabaseConfig {
  host: string;
  port: number;
  database: string;
  username: string;
  password: string;
  ssl: boolean;
}

export interface RedisConfig {
  host: string;
  port: number;
  password?: string;
  db: number;
}

export interface BlockchainConfig {
  ethereum: {
    rpcUrl: string;
    chainId: number;
  };
  bsc: {
    rpcUrl: string;
    chainId: number;
  };
  tron: {
    rpcUrl: string;
    chainId: number;
  };
  bitcoin: {
    rpcUrl: string;
    chainId: number;
  };
}

export interface CryptoConfig {
  systemPrivateKeyPath: string;
  systemPublicKeyPath: string;
  adminPublicKeyPath: string;
  adminOperatorId: string;
}

export interface WebhookConfig {
  timeout: number;
  retryCount: number;
  retryDelay: number;
}

export interface CollectionConfig {
  intervalMinutes: number;
  gasLimit: number;
}

export interface SchedulerConfig {
  enabled: boolean;
  // 余额扫描任务间隔 (秒)
  balanceScanInterval: number;
  // 转账执行任务间隔 (秒)
  transferExecInterval: number;
  // Webhook重试任务间隔 (秒)
  webhookRetryInterval: number;
  // 手动触发模式 (true时不自动运行定时任务)
  manualMode: boolean;
  // 测试模式 (true时跳过签名验证)
  testMode?: boolean;
}

export interface TokenConfig {
  symbol: string;
  decimals: number;
  contractAddress: string;
  name: string;
}

export interface TokensConfig {
  bscTestnet: Record<string, TokenConfig>;
  bscMainnet: Record<string, TokenConfig>;
  ethereum: Record<string, TokenConfig>;
  tron: Record<string, TokenConfig>;
}

export interface ABIConfig {
  local_abi_directory: string;
  abi_mapping?: Record<string, string>;
}

export interface AppConfig {
  nodeEnv: string;
  port: number;
  host: string;
  jwtSecret: string;
  jwtExpiresIn: string;
  database: DatabaseConfig;
  redis: RedisConfig;
  blockchain: BlockchainConfig;
  crypto: CryptoConfig;
  webhook: WebhookConfig;
  collection: CollectionConfig;
  scheduler: SchedulerConfig;
  tokens: TokensConfig;
  abi: ABIConfig;
  logLevel: string;
  logFilePath: string;
}

const config: AppConfig = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '3000', 10),
  host: process.env.HOST || 'localhost',
  jwtSecret: process.env.JWT_SECRET || 'your_jwt_secret_here',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '24h',
  
  database: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    database: process.env.DB_NAME || 'zkpay_saas',
    username: process.env.DB_USER || 'zkpay',
    password: process.env.DB_PASSWORD || 'zkpay',
    ssl: process.env.DB_SSL === 'true',
  },
  
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
    password: process.env.REDIS_PASSWORD || undefined,
    db: parseInt(process.env.REDIS_DB || '0', 10),
  },
  
  blockchain: {
    ethereum: {
      rpcUrl: process.env.ETHEREUM_RPC_URL || 'https://eth-mainnet.g.alchemy.com/v2/your-api-key',
      chainId: 1,
    },
    bsc: {
      rpcUrl: process.env.BSC_RPC_URL || 'https://bsc-dataseed.binance.org/',
      chainId: 56,
    },
    tron: {
      rpcUrl: process.env.TRON_RPC_URL || 'https://api.trongrid.io',
      chainId: 195,
    },
    bitcoin: {
      rpcUrl: process.env.BITCOIN_RPC_URL || 'https://blockstream.info/api',
      chainId: 0,
    },
  },
  
  crypto: {
    systemPrivateKeyPath: process.env.SYSTEM_RSA_PRIVATE_KEY_PATH || './keys/system_private_key.pem',
    systemPublicKeyPath: process.env.SYSTEM_RSA_PUBLIC_KEY_PATH || './keys/system_public_key.pem',
    adminPublicKeyPath: process.env.ADMIN_PUBLIC_KEY_PATH || './keys/admin_public_key.pem',
    adminOperatorId: process.env.ADMIN_OPERATOR_ID || 'admin_system',
  },
  
  webhook: {
    timeout: parseInt(process.env.WEBHOOK_TIMEOUT || '30000', 10),
    retryCount: parseInt(process.env.WEBHOOK_RETRY_COUNT || '3', 10),
    retryDelay: parseInt(process.env.WEBHOOK_RETRY_DELAY || '5000', 10),
  },
  
  collection: {
    intervalMinutes: parseInt(process.env.COLLECTION_INTERVAL_MINUTES || '60', 10),
    gasLimit: parseInt(process.env.COLLECTION_GAS_LIMIT || '200000', 10),
  },
  
  scheduler: {
    enabled: process.env.SCHEDULER_ENABLED !== 'false',
    balanceScanInterval: parseInt(process.env.BALANCE_SCAN_INTERVAL || '600', 10), // 10分钟
    transferExecInterval: parseInt(process.env.TRANSFER_EXEC_INTERVAL || '120', 10), // 2分钟
    webhookRetryInterval: parseInt(process.env.WEBHOOK_RETRY_INTERVAL || '30', 10), // 30秒
    manualMode: process.env.SCHEDULER_MANUAL_MODE === 'true',
    testMode: process.env.NODE_ENV === 'test' || process.env.SCHEDULER_TEST_MODE === 'true' // 测试模式跳过签名验证
  },
  
  // 代币配置
  tokens: {
    // BSC测试网代币
    bscTestnet: {
      '0x337610d27c682e347c9cd60bd4b3b107c9d34ddd': {
        symbol: 'USDT',
        decimals: 18,  // BSC测试网USDT使用18位小数
        contractAddress: '0x337610d27c682E347C9cD60BD4b3b107C9d34dDd',
        name: 'Tether USD (BSC Testnet)'
      },
      '0x64544969ed7ebf5f083679233325356ebe738930': {
        symbol: 'USDC',
        decimals: 18,  // BSC测试网USDC使用18位小数
        contractAddress: '0x64544969ed7EBf5f083679233325356EbE738930',
        name: 'USD Coin (BSC Testnet)'
      },
      '0x0000000000000000000000000000000000000000': {
        symbol: 'BNB',
        decimals: 18,
        contractAddress: '0x0000000000000000000000000000000000000000',
        name: 'Binance Coin (BSC Testnet)'
      }
    },
    
    // BSC主网代币
    bscMainnet: {
      '0x55d398326f99059ff775485246999027b3197955': {
        symbol: 'USDT',
        decimals: 18,  // 实际6位，但统一转换为18位wei值
        contractAddress: '0x55d398326f99059fF775485246999027B3197955',
        name: 'Tether USD (BSC)'
      },
      '0x0000000000000000000000000000000000000000': {
        symbol: 'BNB',
        decimals: 18,
        contractAddress: '0x0000000000000000000000000000000000000000',
        name: 'Binance Coin (BSC)'
      }
    },
    
    // 以太坊主网代币
    ethereum: {
      '0xdac17f958d2ee523a2206206994597c13d831ec7': {
        symbol: 'USDT',
        decimals: 6,   // 以太坊USDT实际是6位小数
        contractAddress: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
        name: 'Tether USD (Ethereum)'
      },
      '0x0000000000000000000000000000000000000000': {
        symbol: 'ETH',
        decimals: 18,
        contractAddress: '0x0000000000000000000000000000000000000000',
        name: 'Ethereum'
      }
    },
    
    // TRON网络代币
    tron: {
      'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t': {
        symbol: 'USDT',
        decimals: 6,   // TRON USDT是6位小数
        contractAddress: 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t',
        name: 'Tether USD (TRON)'
      }
    }
  },
  
  // ABI配置
  abi: {
    local_abi_directory: process.env.ABI_DIRECTORY || '../../contracts/artifacts/contracts',
    abi_mapping: {
      'globalwalletfactory': 'GlobalWalletFactory.sol/GlobalWalletFactory.json',
      'enterprisecollector': 'EnterpriseCollector.sol/EnterpriseCollector.json',
      'userwallet': 'UserWallet.sol/UserWallet.json',
      'testusdt': 'TestUSDT.sol/TestUSDT.json'
    }
  },
  
  logLevel: process.env.LOG_LEVEL || 'info',
  logFilePath: process.env.LOG_FILE_PATH || './logs',
};

export default config;
