/**
 * E2E测试通用配置
 */
const path = require('path');
const fs = require('fs');

// 加载网络配置
const loadNetworkConfig = (network = 'bsc-testnet') => {
  const configPath = path.join(__dirname, `${network}.json`);
  if (!fs.existsSync(configPath)) {
    throw new Error(`网络配置文件不存在: ${configPath}`);
  }
  return JSON.parse(fs.readFileSync(configPath, 'utf8'));
};

// SaaS API配置
const saasApiConfig = {
  baseUrl: process.env.SAAS_API_URL || 'http://localhost:3000/api/external',
  timeout: 30000,
  retryCount: 3,
  retryDelay: 1000
};

// 测试配置
const testConfig = {
  // 当前测试网络
  network: process.env.TEST_NETWORK || 'bsc-testnet',
  
  // SaaS API配置
  saasApi: saasApiConfig,
  
  // 测试数据
  testData: {
    enterprise: {
      name: 'E2E测试企业',
      contactEmail: 'test@enterprise.com',
      contactPhone: '+86-138-0000-0000',
      description: '用于E2E测试的模拟企业',
      supportedChains: ['97'] // BSC
    },
    user: {
      uid: 'test_user_001',
      amount: '1000000000000000000', // 1 BNB (18 decimals)
      tokenId: '0x01' // BNB
    },
    withdrawal: {
      amount: '100000000000000000', // 0.1 BNB
      targetAddress: '0x742d35Cc6634C0532925a3b8D0000000000000000' // 测试地址
    }
  },

  // 测试超时配置
  timeouts: {
    apiCall: 10000,
    blockConfirmation: 60000,
    webhookDelivery: 30000,
    contractDeployment: 120000
  },

  // 并发测试配置
  concurrency: {
    maxParallel: 5,
    batchSize: 10,
    delayBetweenBatches: 2000
  },

  // 监控配置
  monitoring: {
    pollInterval: 5000,
    maxRetries: 20,
    logLevel: 'info'
  }
};

// 获取完整配置
const getTestConfig = () => {
  const networkConfig = loadNetworkConfig(testConfig.network);
  return {
    ...testConfig,
    blockchain: networkConfig
  };
};

// 验证配置
const validateConfig = (config) => {
  const required = [
    'blockchain.rpcUrl',
    'blockchain.chainId',
    'saasApi.baseUrl'
  ];

  for (const key of required) {
    const value = key.split('.').reduce((obj, k) => obj?.[k], config);
    if (!value) {
      throw new Error(`缺少必要配置: ${key}`);
    }
  }

  console.log('✅ 配置验证通过');
  return true;
};

// 打印配置信息
const printConfig = (config) => {
  console.log('🔧 E2E测试配置信息:');
  console.log(`   网络: ${config.blockchain.network}`);
  console.log(`   Chain ID: ${config.blockchain.chainId}`);
  console.log(`   RPC URL: ${config.blockchain.rpcUrl}`);
  console.log(`   SaaS API: ${config.saasApi.baseUrl}`);
  console.log(`   浏览器: ${config.blockchain.explorerUrl}`);
  console.log();
};

module.exports = {
  getTestConfig,
  validateConfig,
  printConfig,
  loadNetworkConfig,
  saasApiConfig,
  testConfig
};
