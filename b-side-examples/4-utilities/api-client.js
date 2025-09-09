/**
 * B端用户专用API客户端
 * 封装所有API调用，提供类型安全的接口和自动签名功能
 */
const axios = require('axios');
const { CryptoUtils } = require('./crypto-utils');
const { Logger } = require('./logger');

class BSideClient {
  constructor(config = {}) {
    this.config = {
      apiUrl: config.apiUrl || process.env.SAAS_API_URL || 'https://payment.zkpay.network/api',
      timeout: config.timeout || 30000,
      retryCount: config.retryCount || 3,
      retryDelay: config.retryDelay || 1000,
      ...config
    };

    this.logger = new Logger('BSideClient');
    this.credentials = null;
    this.privateKey = null;

    // 创建axios实例
    this.client = axios.create({
      baseURL: this.config.apiUrl,
      timeout: this.config.timeout,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'BSideClient/1.0.0'
      }
    });

    // 设置拦截器
    this.setupInterceptors();
  }

  /**
   * 设置请求和响应拦截器
   */
  setupInterceptors() {
    // 请求拦截器
    this.client.interceptors.request.use(
      (config) => {
        // 添加认证头
        if (this.credentials) {
          config.headers['X-PAYMASTER-APIKEY'] = this.credentials.apiKey;
        }

        // 添加时间戳
        config.headers['X-TIMESTAMP'] = Date.now().toString();

        // 如果是需要签名的请求，生成新的签名头
        if (config._needsSignature) {
          const signatureHeaders = this.generateSignatureHeaders(config._signatureData);
          config.headers = {
            ...config.headers,
            ...signatureHeaders
          };
        }

        this.logger.debug(`📡 API请求: ${config.method?.toUpperCase()} ${config.url}`);
        return config;
      },
      (error) => {
        this.logger.error(`❌ 请求拦截器错误: ${error.message}`);
        return Promise.reject(error);
      }
    );

    // 响应拦截器
    this.client.interceptors.response.use(
      (response) => {
        this.logger.debug(`✅ API响应: ${response.status} ${response.config.url}`);
        return response;
      },
      async (error) => {
        const config = error.config;
        
        // 重试逻辑
        if (config && !config._retry && this.shouldRetry(error)) {
          config._retry = true;
          config._retryCount = (config._retryCount || 0) + 1;
          
          if (config._retryCount <= this.config.retryCount) {
            this.logger.warn(`⚠️  请求失败，第${config._retryCount}次重试: ${config.url}`);
            
            // 如果是需要签名的请求，重新生成签名头（避免nonce重复）
            if (config._needsSignature) {
              const signatureHeaders = this.generateSignatureHeaders(config._signatureData);
              config.headers = {
                ...config.headers,
                ...signatureHeaders
              };
            }
            
            await this.sleep(this.config.retryDelay * config._retryCount);
            return this.client(config);
          }
        }

        this.logger.error(`❌ API错误: ${error.response?.status} ${error.config?.url} - ${error.response?.data?.message || error.message}`);
        return Promise.reject(error);
      }
    );
  }

  /**
   * 判断是否应该重试
   */
  shouldRetry(error) {
    if (!error.response) return true; // 网络错误
    const status = error.response.status;
    return status >= 500 || status === 429; // 服务器错误或限流
  }

  /**
   * 设置企业凭证
   */
  setCredentials(apiKey, apiSecret) {
    this.credentials = { apiKey, apiSecret };
    this.logger.info(`🔑 设置企业凭证: ${apiKey.substring(0, 8)}...`);
  }

  /**
   * 设置私钥用于签名
   */
  setPrivateKey(privateKey) {
    this.privateKey = privateKey;
    this.logger.info('🔐 设置RSA私钥');
  }

  /**
   * 生成RSA密钥对
   */
  generateKeyPair() {
    return CryptoUtils.generateRSAKeyPair();
  }

  /**
   * 生成签名参数
   */
  generateSignatureHeaders(data = {}) {
    if (!this.privateKey) {
      throw new Error('请先设置RSA私钥');
    }

    const timestamp = Date.now().toString();
    const nonce = CryptoUtils.generateNonce();
    
    const signatureData = {
      ...data,
      timestamp,
      nonce,
      apiKey: this.credentials?.apiKey
    };

    const signature = CryptoUtils.signWithRSA(signatureData, this.privateKey);
    
    return {
      'x-paymaster-timestamp': timestamp,
      'x-paymaster-nonce': nonce,
      'x-paymaster-signature': signature
    };
  }

  /**
   * 发送带签名的请求
   */
  async signedRequest(method, url, data = {}) {
    if (!this.privateKey) {
      throw new Error('请先设置RSA私钥');
    }

    // 创建一个特殊的配置，标记为需要签名的请求
    const config = {
      method,
      url,
      data: data,
      _needsSignature: true,
      _signatureData: data
    };

    try {
      const response = await this.client(config);
      
      return {
        success: true,
        data: response.data.data || response.data,
        message: response.data.message
      };
    } catch (error) {
      return {
        success: false,
        message: error.response?.data?.message || error.message,
        error: error.response?.data
      };
    }
  }

  /**
   * 普通请求（不需要签名）
   */
  async request(method, url, data = {}) {
    try {
      const response = await this.client({
        method,
        url,
        data: method === 'GET' ? undefined : data,
        params: method === 'GET' ? data : undefined
      });
      
      return {
        success: true,
        data: response.data.data || response.data,
        message: response.data.message
      };
    } catch (error) {
      return {
        success: false,
        message: error.response?.data?.message || error.message,
        error: error.response?.data
      };
    }
  }

  // ==================== 企业管理接口 ====================

  /**
   * 注册企业
   */
  async registerEnterprise(enterpriseData) {
    return await this.request('POST', '/enterprise/register', enterpriseData);
  }

  /**
   * 上传公钥
   */
  async uploadPublicKey(publicKey, keyName) {
    return await this.signedRequest('POST', '/management/upload-public-key', {
      publicKey,
      keyName
    });
  }

  /**
   * 配置Webhook
   */
  async configureWebhook(webhookConfig) {
    return await this.signedRequest('POST', '/management/webhook-config', webhookConfig);
  }

  /**
   * 测试Webhook
   */
  async testWebhook() {
    return await this.signedRequest('POST', '/management/webhook-test');
  }

  /**
   * 获取企业信息
   */
  async getEnterpriseInfo() {
    return await this.request('GET', '/enterprise/info');
  }

  /**
   * 获取企业配置
   */
  async getEnterpriseConfig() {
    return await this.request('GET', '/enterprise/config');
  }

  /**
   * 获取企业状态
   */
  async getEnterpriseStatus(enterpriseId = null) {
    const url = enterpriseId ? `/enterprise/status/${enterpriseId}` : '/enterprise/status';
    return await this.request('GET', url);
  }

  /**
   * 更新企业信息
   */
  async updateEnterprise(updateData) {
    return await this.signedRequest('PUT', '/enterprise/update', updateData);
  }

  /**
   * 重新生成API凭证
   */
  async regenerateCredentials() {
    return await this.signedRequest('POST', '/enterprise/regenerate-credentials');
  }

  // ==================== 地址管理接口 ====================

  /**
   * 生成充值地址
   */
  async generateDepositAddress(uid, chainId) {
    return await this.signedRequest('POST', '/deposit/generate-address', {
      uid,
      chainId
    });
  }

  /**
   * 预测确定性充值地址
   */
  async predictDepositAddress(uid, chainId) {
    return await this.signedRequest('POST', '/deposit/predict-address', {
      uid,
      chainId
    });
  }

  /**
   * 获取地址池
   */
  async getAddressPools(chainId) {
    return await this.signedRequest('GET', `/management/address-pools/${chainId}`);
  }

  /**
   * 获取地址统计
   */
  async getAddressStatistics() {
    return await this.request('GET', '/address/statistics');
  }

  // ==================== 订单管理接口 ====================

  /**
   * 创建支付订单
   */
  async createPaymentOrder(orderId, uid, orderDetails, requestAmount, tokenId, supportedChains, timeoutMinutes) {
    return await this.signedRequest('POST', '/order/create', {
      orderId,
      uid,
      orderDetails,
      requestAmount,
      tokenId,
      supportedChains,
      timeoutMinutes
    });
  }

  /**
   * 创建高级支付订单
   */
  async createAdvancedPaymentOrder(orderData) {
    return await this.signedRequest('POST', '/order/create-advanced', orderData);
  }

  /**
   * 获取订单状态
   */
  async getOrderStatus(orderId) {
    return await this.request('GET', `/order/status/${orderId}`);
  }

  /**
   * 获取订单列表
   */
  async getOrderList(queryParams) {
    return await this.request('GET', '/order/list', queryParams);
  }

  /**
   * 获取订单记录
   */
  async getOrderRecords(queryParams) {
    return await this.request('GET', '/management/order-records', queryParams);
  }

  /**
   * 获取订单统计
   */
  async getOrderStatistics() {
    return await this.request('GET', '/order/statistics');
  }

  // ==================== 提现管理接口 ====================

  /**
   * 创建提现申请
   */
  async createWithdrawalRequest(uid, targetAddress, amount, tokenId, chainId, orderId) {
    return await this.signedRequest('POST', '/withdrawal/request', {
      uid,
      targetAddress,
      amount,
      tokenId,
      chainId,
      orderId,
      orderNo: orderId,
      orderNumber: orderId
    });
  }

  /**
   * 创建高级提现申请
   */
  async createAdvancedWithdrawalRequest(withdrawalData) {
    return await this.signedRequest('POST', '/withdrawal/request-advanced', withdrawalData);
  }

  /**
   * 获取提现状态
   */
  async getWithdrawalStatus(uid, withdrawalId) {
    return await this.request('GET', `/withdrawal/status/${uid}/${withdrawalId}`);
  }

  /**
   * 获取提现记录
   */
  async getWithdrawalRecords(queryParams) {
    return await this.request('GET', '/management/withdrawal-records', queryParams);
  }

  /**
   * 获取用户提现记录
   */
  async getUserWithdrawalRecords(uid) {
    return await this.request('GET', `/withdrawal/user-records/${uid}`);
  }

  /**
   * 获取提现统计
   */
  async getWithdrawalStatistics() {
    return await this.request('GET', '/withdrawal/statistics');
  }

  // ==================== 归集管理接口 ====================

  /**
   * 配置自动归集
   */
  async configureAutoCollection(collectionConfig) {
    return await this.signedRequest('POST', '/collection/configure', collectionConfig);
  }

  /**
   * 获取归集记录
   */
  async getCollectionRecords() {
    return await this.request('GET', '/management/collection-records');
  }

  // ==================== 充值管理接口 ====================

  /**
   * 获取充值记录
   */
  async getDepositRecords(queryParams) {
    return await this.request('GET', '/management/deposit-records', queryParams);
  }

  // ==================== 统计查询接口 ====================

  /**
   * 获取业务统计
   */
  async getBusinessStatistics() {
    return await this.request('GET', '/statistics/business');
  }

  /**
   * 获取财务统计
   */
  async getFinancialStatistics() {
    return await this.request('GET', '/statistics/financial');
  }

  /**
   * 获取用户统计
   */
  async getUserStatistics() {
    return await this.request('GET', '/statistics/users');
  }

  // ==================== 系统状态接口 ====================

  /**
   * 获取系统状态
   */
  async getSystemStatus() {
    return await this.request('GET', '/system/status');
  }

  /**
   * 获取区块链状态
   */
  async getBlockchainStatus() {
    return await this.request('GET', '/blockchain/status');
  }

  // ==================== 高级查询接口 ====================

  /**
   * 高级条件查询
   */
  async advancedQuery(type, conditions) {
    return await this.request('POST', '/query/advanced', { type, conditions });
  }

  /**
   * 聚合查询
   */
  async aggregationQuery(type, config) {
    return await this.request('POST', '/query/aggregation', { type, config });
  }

  /**
   * 导出数据
   */
  async exportData(exportConfig) {
    return await this.signedRequest('POST', '/data/export', exportConfig);
  }

  // ==================== 工具方法 ====================

  /**
   * 健康检查
   */
  async healthCheck() {
    return await this.request('GET', '/health');
  }

  /**
   * 获取API版本信息
   */
  async getVersion() {
    return await this.request('GET', '/version');
  }

  /**
   * 等待指定时间
   */
  async sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * 批量请求处理
   */
  async batchRequest(requests, concurrency = 3) {
    const results = [];
    
    for (let i = 0; i < requests.length; i += concurrency) {
      const batch = requests.slice(i, i + concurrency);
      const batchPromises = batch.map(req => 
        this.request(req.method, req.url, req.data).catch(error => ({
          success: false,
          error: error.message
        }))
      );
      
      const batchResults = await Promise.all(batchPromises);
      results.push(...batchResults);
      
      // 批次间延迟
      if (i + concurrency < requests.length) {
        await this.sleep(100);
      }
    }
    
    return results;
  }

  /**
   * 获取客户端配置
   */
  getConfig() {
    return {
      ...this.config,
      hasCredentials: !!this.credentials,
      hasPrivateKey: !!this.privateKey
    };
  }

  /**
   * 销毁客户端
   */
  destroy() {
    this.credentials = null;
    this.privateKey = null;
    this.logger.info('🔒 BSideClient已销毁');
  }
}

module.exports = { BSideClient };
