const axios = require('axios');
const logger = require('./logger');

class RPCClient {
  constructor(upstreamUrls, options = {}) {
    this.upstreamUrls = Array.isArray(upstreamUrls) ? upstreamUrls : [upstreamUrls];
    this.currentIndex = 0;
    this.timeout = options.timeout || 30000;
    this.maxRetries = options.maxRetries || 3;
    this.healthStatus = new Map();
    
    // 初始化健康状态
    this.upstreamUrls.forEach(url => {
      this.healthStatus.set(url, { healthy: true, lastCheck: Date.now() });
    });
    
    // 启动健康检查
    this.startHealthCheck(options.healthCheckInterval || 30000);
  }

  // 获取下一个可用的RPC节点
  getNextUpstream() {
    const healthyUrls = this.upstreamUrls.filter(url => 
      this.healthStatus.get(url)?.healthy !== false
    );
    
    if (healthyUrls.length === 0) {
      logger.warn('所有上游RPC节点都不可用，使用第一个节点');
      return this.upstreamUrls[0];
    }
    
    const url = healthyUrls[this.currentIndex % healthyUrls.length];
    this.currentIndex++;
    return url;
  }

  // 发送RPC请求
  async sendRequest(method, params, id = 1) {
    const requestData = {
      jsonrpc: '2.0',
      method,
      params: params || [],
      id
    };

    let lastError;
    
    for (let attempt = 0; attempt < this.maxRetries; attempt++) {
      const upstreamUrl = this.getNextUpstream();
      
      try {
        logger.debug(`发送RPC请求到 ${upstreamUrl}`, { method, params, attempt });
        
        const response = await axios.post(upstreamUrl, requestData, {
          timeout: this.timeout,
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'BSC-RPC-Relay/1.0'
          }
        });

        if (response.data.error) {
          logger.warn(`RPC错误响应`, { 
            url: upstreamUrl, 
            method, 
            error: response.data.error 
          });
          return response.data;
        }

        logger.debug(`RPC请求成功`, { url: upstreamUrl, method });
        
        // 标记节点为健康
        this.healthStatus.set(upstreamUrl, { healthy: true, lastCheck: Date.now() });
        
        return response.data;
        
      } catch (error) {
        lastError = error;
        logger.warn(`RPC请求失败`, { 
          url: upstreamUrl, 
          method, 
          attempt: attempt + 1,
          error: error.message 
        });
        
        // 标记节点为不健康
        this.healthStatus.set(upstreamUrl, { healthy: false, lastCheck: Date.now() });
        
        // 如果是最后一次尝试，继续抛出错误
        if (attempt === this.maxRetries - 1) {
          break;
        }
        
        // 等待一段时间后重试
        await this.sleep(1000 * (attempt + 1));
      }
    }
    
    logger.error(`所有RPC请求尝试都失败了`, { method, params, error: lastError?.message });
    throw lastError || new Error('所有上游RPC节点都不可用');
  }

  // 健康检查
  async startHealthCheck(interval) {
    setInterval(async () => {
      for (const url of this.upstreamUrls) {
        try {
          const response = await axios.post(url, {
            jsonrpc: '2.0',
            method: 'eth_blockNumber',
            params: [],
            id: 1
          }, {
            timeout: 5000
          });
          
          if (response.data && !response.data.error) {
            this.healthStatus.set(url, { healthy: true, lastCheck: Date.now() });
            logger.debug(`健康检查通过: ${url}`);
          } else {
            this.healthStatus.set(url, { healthy: false, lastCheck: Date.now() });
            logger.warn(`健康检查失败: ${url}`, response.data?.error);
          }
        } catch (error) {
          this.healthStatus.set(url, { healthy: false, lastCheck: Date.now() });
          logger.warn(`健康检查异常: ${url}`, error.message);
        }
      }
    }, interval);
  }

  // 获取健康状态
  getHealthStatus() {
    const status = {};
    this.healthStatus.forEach((value, key) => {
      status[key] = value;
    });
    return status;
  }

  // 工具函数：睡眠
  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

module.exports = RPCClient;
