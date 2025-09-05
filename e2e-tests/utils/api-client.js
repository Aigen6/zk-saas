/**
 * SaaS API客户端
 * 封装所有API调用，支持认证和错误处理
 */
const axios = require('axios');
const crypto = require('crypto-js');
const { testConfig } = require('../config/test-config');

class SaaSApiClient {
  constructor(baseUrl = testConfig.saasApi.baseUrl) {
    this.baseUrl = baseUrl;
    this.timeout = testConfig.saasApi.timeout;
    this.retryCount = testConfig.saasApi.retryCount;
    this.retryDelay = testConfig.saasApi.retryDelay;
    
    // 企业认证信息
    this.enterpriseAuth = null;
    
    // 管理员认证信息
    this.adminAuth = null;

    // 创建axios实例
    this.client = axios.create({
      baseURL: this.baseUrl,
      timeout: this.timeout,
      headers: {
        'Content-Type': 'application/json'
      }
    });

    // 请求拦截器
    this.client.interceptors.request.use(
      (config) => {
        // 添加企业认证
        if (this.enterpriseAuth) {
          config.headers['X-PAYMASTER-APIKEY'] = this.enterpriseAuth.apiKey;
        }

        // 添加管理员认证
        if (this.adminAuth) {
          config.headers['X-ADMIN-TOKEN'] = this.adminAuth.token;
          config.headers['X-ADMIN-ROLE'] = this.adminAuth.role;
        }

        console.log(`📡 API请求: ${config.method?.toUpperCase()} ${config.url}`);
        return config;
      },
      (error) => Promise.reject(error)
    );

    // 响应拦截器
    this.client.interceptors.response.use(
      (response) => {
        console.log(`✅ API响应: ${response.status} ${response.config.url}`);
        return response;
      },
      (error) => {
        console.log(`❌ API错误: ${error.response?.status} ${error.config?.url} - ${error.response?.data?.message || error.message}`);
        return Promise.reject(error);
      }
    );
  }

  // ==================== 认证方法 ====================

  /**
   * 设置企业认证信息
   */
  setEnterpriseAuth(apiKey, apiSecret) {
    this.enterpriseAuth = { apiKey, apiSecret };
    console.log(`🔑 设置企业认证: API Key = ${apiKey.substring(0, 8)}...`);
  }

  /**
   * 通用GET请求方法
   */
  async get(url, apiKey = null) {
    try {
      const headers = {};
      if (apiKey) {
        headers['x-paymaster-apikey'] = apiKey;
      }
      
      const response = await this.client.get(url, { headers });
      return response.data;
    } catch (error) {
      throw error;
    }
  }

  /**
   * 发送带RSA签名的请求
   */
  async postWithSignature(url, data, privateKey) {
    // 生成时间戳和随机数
    const timestamp = Date.now().toString();
    const nonce = Math.random().toString(36).substring(2, 15);
    
    // 构建签名参数 - 包含apiKey但不包含apiSecret（apiSecret仅用于签名）
    const signatureParams = {
      apiKey: this.enterpriseAuth.apiKey,
      timestamp,
      nonce,
      ...data
    };
    
    // 生成签名
    const signature = this.generateRSASignature(signatureParams, privateKey);
    
    // 发送请求
    const response = await this.client.post(url, data, {
      headers: {
        'x-paymaster-apikey': this.enterpriseAuth.apiKey,
        'x-paymaster-timestamp': timestamp,
        'x-paymaster-nonce': nonce, 
        'x-paymaster-signature': signature
      }
    });
    
    return response.data;
  }

  /**
   * 设置管理员认证信息
   */
  setAdminAuth(token, role) {
    this.adminAuth = { token, role };
    console.log(`🔑 设置管理员认证: Role = ${role}`);
  }

  /**
   * 生成RSA签名
   */
  generateRSASignature(data, privateKeyPem) {
    try {
      // 构建签名字符串（按字典序排序参数）
      const params = typeof data === 'string' ? { data } : data;
      const sortedKeys = Object.keys(params).sort();
      const paramPairs = sortedKeys.map(key => {
        const value = params[key];
        // 对象类型需要JSON序列化，避免[object Object]
        const serializedValue = typeof value === 'object' && value !== null 
          ? JSON.stringify(value) 
          : String(value);
        return `${key}=${serializedValue}`;
      });
      const signatureString = paramPairs.join('&');
      
      console.log('🔍 客户端签名调试:', {
        params,
        signatureString,
        signatureStringLength: signatureString.length
      });
      
      // 尝试使用Node.js crypto模块生成RSA-SHA256签名
      try {
        const sign = require('crypto').createSign('RSA-SHA256');
        sign.update(signatureString, 'utf8');
        return sign.sign(privateKeyPem, 'base64');
      } catch (cryptoError) {
        console.log('Node.js crypto签名失败，尝试使用node-forge:', cryptoError.message);
        
        // 使用node-forge作为备用方案
        const forge = require('node-forge');
        const privateKey = forge.pki.privateKeyFromPem(privateKeyPem);
        const md = forge.md.sha256.create();
        md.update(signatureString, 'utf8');
        const signature = privateKey.sign(md);
        return forge.util.encode64(signature);
      }
    } catch (error) {
      console.error('RSA签名生成失败:', error);
      // 如果签名失败，返回模拟签名用于测试
      const dataString = typeof data === 'string' ? data : JSON.stringify(data);
      const hash = crypto.SHA256(dataString).toString();
      return `mock_signature_${hash.substring(0, 32)}`;
    }
  }

  // ==================== 企业管理接口 ====================

  /**
   * 0.1 企业注册
   */
  async registerEnterprise(enterpriseData) {
    const response = await this.client.post('/enterprise/register', enterpriseData);
    return response.data;
  }

  /**
   * 0.2 查询企业状态
   */
  async getEnterpriseStatus(enterpriseId) {
    const response = await this.client.get(`/enterprise/status/${enterpriseId}`);
    return response.data;
  }

  /**
   * 0.3 企业信息更新
   */
  async updateEnterprise(updateData) {
    const response = await this.client.put('/enterprise/update', updateData);
    return response.data;
  }

  /**
   * 0.4 重新生成API凭证
   */
  async regenerateCredentials() {
    const response = await this.client.post('/enterprise/regenerate-credentials');
    return response.data;
  }

  // ==================== 配置类接口 ====================

  /**
   * 1.1 上传B端用户公钥
   */
  async uploadPublicKey(publicKey, keyName) {
    const response = await this.client.post('/management/upload-public-key', {
      publicKey,
      keyName
    });
    return response.data;
  }

  /**
   * 1.2 获取系统公钥
   */
  async getSystemPublicKey() {
    const response = await this.client.get('/management/system-public-key');
    return response.data;
  }

  /**
   * 1.3 配置Webhook地址
   */
  async configWebhook(webhookUrl, events, retryCount = 3, timeout = 30000) {
    const response = await this.client.post('/management/webhook-config', {
      webhookUrl,
      events,
      retryCount,
      timeout
    });
    return response.data;
  }

  /**
   * 1.4 测试Webhook连接
   */
  async testWebhook() {
    const response = await this.client.post('/management/webhook-test');
    return response.data;
  }

  /**
   * 1.5 查询企业配置
   */
  async getEnterpriseConfig() {
    const response = await this.client.get('/management/enterprise-config');
    return response.data;
  }

  /**
   * 1.6 配置自动归集策略
   */
  async configAutoCollection(config, privateKey) {
    return await this.postWithSignature('/management/auto-collection-config', config, privateKey);
  }

  // ==================== 业务类接口 ====================

  /**
   * 2.1 生成充值地址
   */
  async generateDepositAddress(uid, chainId, tokenId, privateKey) {
    const data = {
      uid,
      chainId,
      tokenId
    };
    return await this.postWithSignature('/deposit/generate-address', data, privateKey);
  }

  /**
   * 2.2 提现申请
   */
  async createWithdrawalRequest(uid, targetAddress, amount, tokenId, chainId, privateKey, orderNo = null) {
    const data = {
      uid,
      targetAddress,
      amount,
      tokenId,
      chainId,
      orderNo: orderNo || `wd_${Date.now()}_${uid}`
    };
    return await this.postWithSignature('/withdrawal/request', data, privateKey);
  }

  /**
   * 2.3 创建支付订单
   */
  async createPaymentOrder(orderId, uid, orderDetails, requestAmount, tokenId, supportedChains, timeoutMinutes, privateKey) {
    // 确保orderDetails包含必填的title字段
    const completeOrderDetails = {
      title: orderDetails.title || orderDetails.productName || '订单',
      ...orderDetails
    };
    
    const data = {
      orderId,
      uid,
      orderDetails: completeOrderDetails,
      requestAmount,
      tokenId,
      supportedChains,
      timeoutMinutes
    };
    return await this.postWithSignature('/order/create', data, privateKey);
  }

  // ==================== 查询类接口 ====================

  /**
   * 3.1 查询企业地址池
   */
  async getAddressPools(chainId) {
    const response = await this.client.get(`/management/address-pools/${chainId}`);
    return response.data;
  }

  /**
   * 3.2 查询订单状态
   */
  async getOrderStatus(orderId) {
    const response = await this.client.get(`/order/status/${orderId}`);
    return response.data;
  }

  /**
   * 3.7 查询归集记录
   */
  async getCollectionRecords(filters = {}) {
    const params = new URLSearchParams(filters);
    const response = await this.client.get(`/management/collection-records?${params}`);
    return response.data;
  }

  // ==================== 管理端接口 ====================

  /**
   * 4.1 管理员登录
   */
  async adminLogin(username, password) {
    const response = await this.client.post('/admin/login', {
      username,
      password
    });
    
    if (response.data.success) {
      this.setAdminAuth(response.data.data.token, response.data.data.admin.role);
    }
    
    return response.data;
  }

  /**
   * 4.2 管理员登出
   */
  async adminLogout() {
    const response = await this.client.post('/admin/logout');
    this.adminAuth = null;
    return response.data;
  }

  /**
   * 4.3 查询待签名的收款地址
   */
  async getPendingCollectionAddresses(filters = {}) {
    const params = new URLSearchParams(filters);
    const response = await this.client.get(`/admin/collection-addresses/pending?${params}`);
    return response.data;
  }

  /**
   * 4.4 设置收款地址签名
   */
  async signCollectionAddress(configId, approved, reason, salt, blockchainSignature) {
    const response = await this.client.post(`/admin/collection-addresses/${configId}/sign`, {
      approved,
      reason,
      salt,
      blockchainSignature
    });
    return response.data;
  }

  /**
   * 4.5 查询企业审计日志
   */
  async getEnterpriseAuditLogs(enterpriseId, filters = {}) {
    const params = new URLSearchParams(filters);
    const response = await this.client.get(`/admin/enterprises/${enterpriseId}/audit-logs?${params}`);
    return response.data;
  }

  // ==================== 工具方法 ====================

  /**
   * 等待指定时间
   */
  async sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * 重试执行函数
   */
  async retry(fn, retries = this.retryCount) {
    for (let i = 0; i < retries; i++) {
      try {
        return await fn();
      } catch (error) {
        if (i === retries - 1) throw error;
        console.log(`⚠️  重试 ${i + 1}/${retries}: ${error.message}`);
        await this.sleep(this.retryDelay);
      }
    }
  }

  /**
   * 健康检查
   */
  async healthCheck() {
    try {
      const response = await this.client.get('/health');
      return response.data;
    } catch (error) {
      throw new Error(`SaaS服务不可用: ${error.message}`);
    }
  }
}

module.exports = { SaaSApiClient };
