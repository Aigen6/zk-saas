/**
 * 配置管理器
 * 统一管理不同环境的配置，支持环境变量和配置文件
 */
const fs = require('fs');
const path = require('path');

class ConfigManager {
  constructor() {
    this.config = {};
    this.environment = process.env.NODE_ENV || 'development';
    this.configPath = path.join(__dirname, '../config');
  }

  /**
   * 加载配置
   */
  static load(environment = null) {
    const manager = new ConfigManager();
    if (environment) {
      manager.environment = environment;
    }
    manager.loadConfig();
    return manager;
  }

  /**
   * 加载配置文件
   */
  loadConfig() {
    try {
      // 加载默认配置
      const defaultConfig = this.loadDefaultConfig();
      
      // 加载环境特定配置
      const envConfig = this.loadEnvironmentConfig();
      
      // 加载环境变量配置
      const envVarConfig = this.loadEnvironmentVariables();
      
      // 合并配置（优先级：环境变量 > 环境配置 > 默认配置）
      this.config = {
        ...defaultConfig,
        ...envConfig,
        ...envVarConfig
      };

      // 验证配置
      this.validateConfig();
      
      return this.config;
    } catch (error) {
      throw new Error(`配置加载失败: ${error.message}`);
    }
  }

  /**
   * 加载默认配置
   */
  loadDefaultConfig() {
    return {
      // API配置
      api: {
        baseUrl: 'https://payment.zkpay.network/api',
        timeout: 30000,
        retryCount: 3,
        retryDelay: 1000
      },
      
      // 区块链配置
      blockchain: {
        network: 'bsc-testnet',
        chainId: '97',
        rpcUrl: 'https://data-seed-prebsc-1-s1.binance.org:8545',
        explorerUrl: 'https://testnet.bscscan.com',
        gasSettings: {
          gasPrice: '5000000000', // 5 Gwei
          gasLimit: '21000'
        }
      },
      
      // 企业配置
      enterprise: {
        apiKey: null,
        apiSecret: null,
        privateKey: null,
        publicKey: null
      },
      
      // 日志配置
      logging: {
        level: 'info',
        format: 'json',
        file: null,
        console: true
      },
      
      // 安全配置
      security: {
        encryptionKey: null,
        jwtSecret: null,
        sessionTimeout: 3600
      },
      
      // 测试配置
      testing: {
        mockMode: false,
        testDataPath: './test-data',
        reportPath: './test-reports'
      }
    };
  }

  /**
   * 加载环境特定配置
   */
  loadEnvironmentConfig() {
    const configFile = path.join(this.configPath, `${this.environment}.json`);
    
    if (fs.existsSync(configFile)) {
      try {
        const configData = fs.readFileSync(configFile, 'utf8');
        return JSON.parse(configData);
      } catch (error) {
        console.warn(`警告: 无法解析环境配置文件 ${configFile}: ${error.message}`);
        return {};
      }
    }
    
    return {};
  }

  /**
   * 加载环境变量配置
   */
  loadEnvironmentVariables() {
    const envConfig = {};

    // API配置
    if (process.env.SAAS_API_URL) {
      envConfig.api = { ...envConfig.api, baseUrl: process.env.SAAS_API_URL };
    }
    if (process.env.API_TIMEOUT) {
      envConfig.api = { ...envConfig.api, timeout: parseInt(process.env.API_TIMEOUT) };
    }

    // 企业配置
    if (process.env.ENTERPRISE_API_KEY) {
      envConfig.enterprise = { ...envConfig.enterprise, apiKey: process.env.ENTERPRISE_API_KEY };
    }
    if (process.env.ENTERPRISE_API_SECRET) {
      envConfig.enterprise = { ...envConfig.enterprise, apiSecret: process.env.ENTERPRISE_API_SECRET };
    }
    if (process.env.ENTERPRISE_PRIVATE_KEY) {
      envConfig.enterprise = { ...envConfig.enterprise, privateKey: process.env.ENTERPRISE_PRIVATE_KEY };
    }

    // 区块链配置
    if (process.env.BLOCKCHAIN_NETWORK) {
      envConfig.blockchain = { ...envConfig.blockchain, network: process.env.BLOCKCHAIN_NETWORK };
    }
    if (process.env.BLOCKCHAIN_RPC_URL) {
      envConfig.blockchain = { ...envConfig.blockchain, rpcUrl: process.env.BLOCKCHAIN_RPC_URL };
    }
    if (process.env.CHAIN_ID) {
      envConfig.blockchain = { ...envConfig.blockchain, chainId: process.env.CHAIN_ID };
    }

    // 日志配置
    if (process.env.LOG_LEVEL) {
      envConfig.logging = { ...envConfig.logging, level: process.env.LOG_LEVEL };
    }
    if (process.env.LOG_FILE) {
      envConfig.logging = { ...envConfig.logging, file: process.env.LOG_FILE };
    }

    // 安全配置
    if (process.env.ENCRYPTION_KEY) {
      envConfig.security = { ...envConfig.security, encryptionKey: process.env.ENCRYPTION_KEY };
    }
    if (process.env.JWT_SECRET) {
      envConfig.security = { ...envConfig.security, jwtSecret: process.env.JWT_SECRET };
    }

    return envConfig;
  }

  /**
   * 验证配置
   */
  validateConfig() {
    const required = [
      'api.baseUrl',
      'blockchain.network',
      'blockchain.chainId'
    ];

    const missing = [];
    
    for (const key of required) {
      if (!this.getNestedValue(this.config, key)) {
        missing.push(key);
      }
    }

    if (missing.length > 0) {
      throw new Error(`缺少必要配置项: ${missing.join(', ')}`);
    }

    // 验证URL格式
    if (this.config.api.baseUrl && !this.isValidUrl(this.config.api.baseUrl)) {
      throw new Error('API基础URL格式无效');
    }

    // 验证链ID格式
    if (this.config.blockchain.chainId && !/^\d+$/.test(this.config.blockchain.chainId)) {
      throw new Error('链ID必须是数字');
    }
  }

  /**
   * 获取嵌套配置值
   */
  getNestedValue(obj, path) {
    return path.split('.').reduce((current, key) => current?.[key], obj);
  }

  /**
   * 设置嵌套配置值
   */
  setNestedValue(obj, path, value) {
    const keys = path.split('.');
    const lastKey = keys.pop();
    const target = keys.reduce((current, key) => {
      if (!current[key]) current[key] = {};
      return current[key];
    }, obj);
    target[lastKey] = value;
  }

  /**
   * 验证URL格式
   */
  isValidUrl(string) {
    try {
      new URL(string);
      return true;
    } catch (_) {
      return false;
    }
  }

  /**
   * 获取配置值
   */
  get(key, defaultValue = null) {
    const value = this.getNestedValue(this.config, key);
    return value !== undefined ? value : defaultValue;
  }

  /**
   * 设置配置值
   */
  set(key, value) {
    this.setNestedValue(this.config, key, value);
  }

  /**
   * 检查配置项是否存在
   */
  has(key) {
    return this.getNestedValue(this.config, key) !== undefined;
  }

  /**
   * 获取所有配置
   */
  getAll() {
    return { ...this.config };
  }

  /**
   * 获取环境名称
   */
  getEnvironment() {
    return this.environment;
  }

  /**
   * 是否为开发环境
   */
  isDevelopment() {
    return this.environment === 'development';
  }

  /**
   * 是否为生产环境
   */
  isProduction() {
    return this.environment === 'production';
  }

  /**
   * 是否为测试环境
   */
  isTest() {
    return this.environment === 'test';
  }

  /**
   * 保存配置到文件
   */
  saveToFile(filePath = null) {
    const targetPath = filePath || path.join(this.configPath, `${this.environment}.json`);
    
    try {
      // 确保目录存在
      const dir = path.dirname(targetPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      // 保存配置（排除敏感信息）
      const safeConfig = this.getSafeConfig();
      fs.writeFileSync(targetPath, JSON.stringify(safeConfig, null, 2));
      
      return targetPath;
    } catch (error) {
      throw new Error(`配置保存失败: ${error.message}`);
    }
  }

  /**
   * 获取安全的配置（排除敏感信息）
   */
  getSafeConfig() {
    const safeConfig = JSON.parse(JSON.stringify(this.config));
    
    // 隐藏敏感信息
    const sensitiveKeys = [
      'enterprise.apiSecret',
      'enterprise.privateKey',
      'security.encryptionKey',
      'security.jwtSecret'
    ];

    for (const key of sensitiveKeys) {
      const value = this.getNestedValue(safeConfig, key);
      if (value) {
        this.setNestedValue(safeConfig, key, '***HIDDEN***');
      }
    }

    return safeConfig;
  }

  /**
   * 从文件加载配置
   */
  loadFromFile(filePath) {
    try {
      if (!fs.existsSync(filePath)) {
        throw new Error(`配置文件不存在: ${filePath}`);
      }

      const configData = fs.readFileSync(filePath, 'utf8');
      const fileConfig = JSON.parse(configData);
      
      // 合并配置
      this.config = {
        ...this.config,
        ...fileConfig
      };

      return this.config;
    } catch (error) {
      throw new Error(`从文件加载配置失败: ${error.message}`);
    }
  }

  /**
   * 重新加载配置
   */
  reload() {
    return this.loadConfig();
  }

  /**
   * 克隆配置管理器
   */
  clone() {
    const cloned = new ConfigManager();
    cloned.environment = this.environment;
    cloned.config = JSON.parse(JSON.stringify(this.config));
    return cloned;
  }

  /**
   * 合并配置
   */
  merge(otherConfig) {
    this.config = {
      ...this.config,
      ...otherConfig
    };
    return this.config;
  }

  /**
   * 重置配置为默认值
   */
  reset() {
    this.config = this.loadDefaultConfig();
    return this.config;
  }

  /**
   * 打印配置信息（安全版本）
   */
  printConfig() {
    const safeConfig = this.getSafeConfig();
    console.log('🔧 当前配置:');
    console.log(`   环境: ${this.environment}`);
    console.log(`   API地址: ${safeConfig.api.baseUrl}`);
    console.log(`   区块链网络: ${safeConfig.blockchain.network}`);
    console.log(`   链ID: ${safeConfig.blockchain.chainId}`);
    console.log(`   日志级别: ${safeConfig.logging.level}`);
    console.log();
  }

  /**
   * 导出配置为环境变量格式
   */
  exportAsEnvVars() {
    const envVars = [];
    
    const mapping = {
      'api.baseUrl': 'SAAS_API_URL',
      'api.timeout': 'API_TIMEOUT',
      'enterprise.apiKey': 'ENTERPRISE_API_KEY',
      'enterprise.apiSecret': 'ENTERPRISE_API_SECRET',
      'enterprise.privateKey': 'ENTERPRISE_PRIVATE_KEY',
      'blockchain.network': 'BLOCKCHAIN_NETWORK',
      'blockchain.rpcUrl': 'BLOCKCHAIN_RPC_URL',
      'blockchain.chainId': 'CHAIN_ID',
      'logging.level': 'LOG_LEVEL',
      'logging.file': 'LOG_FILE',
      'security.encryptionKey': 'ENCRYPTION_KEY',
      'security.jwtSecret': 'JWT_SECRET'
    };

    for (const [configKey, envKey] of Object.entries(mapping)) {
      const value = this.getNestedValue(this.config, configKey);
      if (value !== null && value !== undefined) {
        envVars.push(`${envKey}=${value}`);
      }
    }

    return envVars;
  }

  /**
   * 生成示例.env文件
   */
  generateEnvExample() {
    const envVars = this.exportAsEnvVars();
    const exampleContent = [
      '# ZK SaaS B端集成示例环境变量配置',
      '# 复制此文件为.env并填入实际值',
      '',
      '# API配置',
      'SAAS_API_URL=https://payment.zkpay.network/api',
      'API_TIMEOUT=30000',
      '',
      '# 企业认证配置',
      'ENTERPRISE_API_KEY=your_api_key_here',
      'ENTERPRISE_API_SECRET=your_api_secret_here',
      'ENTERPRISE_PRIVATE_KEY=your_private_key_here',
      '',
      '# 区块链配置',
      'BLOCKCHAIN_NETWORK=bsc-testnet',
      'BLOCKCHAIN_RPC_URL=https://data-seed-prebsc-1-s1.binance.org:8545',
      'CHAIN_ID=97',
      '',
      '# 日志配置',
      'LOG_LEVEL=info',
      'LOG_FILE=./logs/app.log',
      '',
      '# 安全配置',
      'ENCRYPTION_KEY=your_encryption_key_here',
      'JWT_SECRET=your_jwt_secret_here'
    ].join('\n');

    return exampleContent;
  }
}

module.exports = { ConfigManager };
