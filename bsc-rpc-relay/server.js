require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const fs = require('fs');
const path = require('path');

const logger = require('./lib/logger');
const RPCClient = require('./lib/rpc-client');
const CustomResponseHandler = require('./lib/custom-response-handler');

class BSCRPCRelay {
  constructor() {
    this.app = express();
    this.port = process.env.PORT || 8545;
    
    // 初始化上游RPC客户端
    const upstreamUrls = (process.env.UPSTREAM_RPC_URLS || 'https://bsc-dataseed1.binance.org').split(',');
    this.rpcClient = new RPCClient(upstreamUrls, {
      timeout: parseInt(process.env.REQUEST_TIMEOUT) || 30000,
      maxRetries: parseInt(process.env.MAX_RETRIES) || 3,
      healthCheckInterval: (parseInt(process.env.HEALTH_CHECK_INTERVAL) || 30) * 1000
    });
    
    // 初始化自定义响应处理器
    const customConfigPath = process.env.CUSTOM_ADDRESSES_CONFIG || './config/custom-addresses.json';
    this.customHandler = new CustomResponseHandler(customConfigPath);
    this.enableCustomResponses = process.env.ENABLE_CUSTOM_RESPONSES === 'true';
    
    this.setupMiddleware();
    this.setupRoutes();
    this.setupErrorHandling();
  }

  // 设置中间件
  setupMiddleware() {
    // 安全中间件
    this.app.use(helmet());
    
    // CORS
    this.app.use(cors({
      origin: '*',
      methods: ['GET', 'POST', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization']
    }));
    
    // 解析JSON
    this.app.use(express.json({ limit: '10mb' }));
    
    // 请求日志
    if (process.env.ENABLE_REQUEST_LOGGING === 'true') {
      this.app.use((req, res, next) => {
        const startTime = Date.now();
        
        res.on('finish', () => {
          const duration = Date.now() - startTime;
          logger.info('HTTP请求', {
            method: req.method,
            url: req.url,
            status: res.statusCode,
            duration: `${duration}ms`,
            userAgent: req.get('User-Agent'),
            ip: req.ip
          });
        });
        
        next();
      });
    }
  }

  // 设置路由
  setupRoutes() {
    // 主RPC端点
    this.app.post('/', this.handleRPCRequest.bind(this));
    
    // 健康检查
    this.app.get('/health', this.handleHealthCheck.bind(this));
    
    // 状态信息
    this.app.get('/status', this.handleStatus.bind(this));
    
    // 管理接口 - 添加自定义地址
    this.app.post('/admin/custom-address', this.handleAddCustomAddress.bind(this));
    
    // 管理接口 - 删除自定义地址
    this.app.delete('/admin/custom-address/:address', this.handleRemoveCustomAddress.bind(this));
    
    // 管理接口 - 获取自定义配置
    this.app.get('/admin/custom-config', this.handleGetCustomConfig.bind(this));
    
    // ERC20管理接口
    this.app.post('/admin/erc20-contract', this.handleAddERC20Contract.bind(this));
    this.app.delete('/admin/erc20-contract/:address', this.handleRemoveERC20Contract.bind(this));
    this.app.put('/admin/erc20-balance', this.handleUpdateERC20Balance.bind(this));
    
    // 根路径
    this.app.get('/', (req, res) => {
      res.json({
        name: 'BSC RPC Relay',
        version: '1.0.0',
        description: 'BSC RPC中继节点，支持自定义地址响应',
        endpoints: {
          rpc: 'POST /',
          health: 'GET /health',
          status: 'GET /status',
          admin: {
            addCustomAddress: 'POST /admin/custom-address',
            removeCustomAddress: 'DELETE /admin/custom-address/:address',
            getCustomConfig: 'GET /admin/custom-config',
            addERC20Contract: 'POST /admin/erc20-contract',
            removeERC20Contract: 'DELETE /admin/erc20-contract/:address',
            updateERC20Balance: 'PUT /admin/erc20-balance'
          }
        }
      });
    });
  }

  // 处理RPC请求
  async handleRPCRequest(req, res) {
    try {
      const { method, params, id } = req.body;
      
      if (!method) {
        return res.status(400).json({
          jsonrpc: '2.0',
          id: id || null,
          error: {
            code: -32600,
            message: '无效的请求'
          }
        });
      }

      logger.debug('收到RPC请求', { method, params, id });

      // 检查是否需要自定义响应
      if (this.enableCustomResponses && this.customHandler.shouldCustomHandle(method, params)) {
        const customResponse = this.customHandler.handleCustomResponse(method, params, id);
        if (customResponse) {
          logger.info('返回自定义响应', { method, params });
          return res.json(customResponse);
        }
      }

      // 转发到上游RPC节点
      const response = await this.rpcClient.sendRequest(method, params, id);
      res.json(response);
      
    } catch (error) {
      logger.error('处理RPC请求失败', { error: error.message, stack: error.stack });
      
      res.status(500).json({
        jsonrpc: '2.0',
        id: req.body?.id || null,
        error: {
          code: -32603,
          message: '内部服务器错误'
        }
      });
    }
  }

  // 健康检查
  async handleHealthCheck(req, res) {
    try {
      const healthStatus = this.rpcClient.getHealthStatus();
      const healthyCount = Object.values(healthStatus).filter(status => status.healthy).length;
      const totalCount = Object.keys(healthStatus).length;
      
      const isHealthy = healthyCount > 0;
      
      res.status(isHealthy ? 200 : 503).json({
        status: isHealthy ? 'healthy' : 'unhealthy',
        upstreams: healthStatus,
        summary: {
          healthy: healthyCount,
          total: totalCount,
          ratio: `${healthyCount}/${totalCount}`
        },
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      logger.error('健康检查失败', error);
      res.status(500).json({
        status: 'error',
        message: error.message
      });
    }
  }

  // 状态信息
  async handleStatus(req, res) {
    try {
      const healthStatus = this.rpcClient.getHealthStatus();
      const customData = this.customHandler.getCustomData();
      
      res.json({
        service: 'BSC RPC Relay',
        version: '1.0.0',
        uptime: process.uptime(),
        memory: process.memoryUsage(),
        upstreams: healthStatus,
        customResponses: {
          enabled: this.enableCustomResponses,
          addresses: Object.keys(customData.customAddresses || {}).length,
          transactions: Object.keys(customData.customTransactions || {}).length,
          blocks: Object.keys(customData.customBlocks || {}).length,
          erc20Contracts: Object.keys(customData.erc20Contracts || {}).length
        },
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      logger.error('获取状态信息失败', error);
      res.status(500).json({
        error: error.message
      });
    }
  }

  // 添加自定义地址
  async handleAddCustomAddress(req, res) {
    try {
      const { address, data } = req.body;
      
      if (!address || !data) {
        return res.status(400).json({
          error: '缺少必需的参数: address, data'
        });
      }
      
      this.customHandler.addCustomAddress(address, data);
      
      res.json({
        success: true,
        message: '自定义地址添加成功',
        address,
        data
      });
    } catch (error) {
      logger.error('添加自定义地址失败', error);
      res.status(500).json({
        error: error.message
      });
    }
  }

  // 删除自定义地址
  async handleRemoveCustomAddress(req, res) {
    try {
      const { address } = req.params;
      
      if (!address) {
        return res.status(400).json({
          error: '缺少地址参数'
        });
      }
      
      this.customHandler.removeCustomAddress(address);
      
      res.json({
        success: true,
        message: '自定义地址删除成功',
        address
      });
    } catch (error) {
      logger.error('删除自定义地址失败', error);
      res.status(500).json({
        error: error.message
      });
    }
  }

  // 获取自定义配置
  async handleGetCustomConfig(req, res) {
    try {
      const customData = this.customHandler.getCustomData();
      res.json(customData);
    } catch (error) {
      logger.error('获取自定义配置失败', error);
      res.status(500).json({
        error: error.message
      });
    }
  }

  // 添加ERC20合约
  async handleAddERC20Contract(req, res) {
    try {
      const { address, data } = req.body;
      
      if (!address || !data) {
        return res.status(400).json({
          error: '缺少必需的参数: address, data'
        });
      }
      
      // 验证地址格式
      if (!/^0x[a-fA-F0-9]{40}$/.test(address)) {
        return res.status(400).json({
          error: '无效的合约地址格式'
        });
      }
      
      this.customHandler.addERC20Contract(address, data);
      
      res.json({
        success: true,
        message: 'ERC20合约添加成功',
        address,
        data
      });
    } catch (error) {
      logger.error('添加ERC20合约失败', error);
      res.status(500).json({
        error: error.message
      });
    }
  }

  // 删除ERC20合约
  async handleRemoveERC20Contract(req, res) {
    try {
      const { address } = req.params;
      
      if (!address) {
        return res.status(400).json({
          error: '缺少合约地址参数'
        });
      }
      
      this.customHandler.removeERC20Contract(address);
      
      res.json({
        success: true,
        message: 'ERC20合约删除成功',
        address
      });
    } catch (error) {
      logger.error('删除ERC20合约失败', error);
      res.status(500).json({
        error: error.message
      });
    }
  }

  // 更新ERC20余额
  async handleUpdateERC20Balance(req, res) {
    try {
      const { contractAddress, userAddress, balance } = req.body;
      
      if (!contractAddress || !userAddress || balance === undefined) {
        return res.status(400).json({
          error: '缺少必需的参数: contractAddress, userAddress, balance'
        });
      }
      
      // 验证地址格式
      if (!/^0x[a-fA-F0-9]{40}$/.test(contractAddress) || !/^0x[a-fA-F0-9]{40}$/.test(userAddress)) {
        return res.status(400).json({
          error: '无效的地址格式'
        });
      }
      
      const success = this.customHandler.updateERC20Balance(contractAddress, userAddress, balance);
      
      if (success) {
        res.json({
          success: true,
          message: 'ERC20余额更新成功',
          contractAddress,
          userAddress,
          balance
        });
      } else {
        res.status(404).json({
          error: 'ERC20合约不存在'
        });
      }
    } catch (error) {
      logger.error('更新ERC20余额失败', error);
      res.status(500).json({
        error: error.message
      });
    }
  }

  // 错误处理
  setupErrorHandling() {
    // 404处理
    this.app.use((req, res) => {
      res.status(404).json({
        error: '端点不存在',
        path: req.path,
        method: req.method
      });
    });

    // 全局错误处理
    this.app.use((error, req, res, next) => {
      logger.error('未处理的错误', { error: error.message, stack: error.stack });
      
      res.status(500).json({
        error: '内部服务器错误'
      });
    });
  }

  // 启动服务器
  start() {
    // 确保日志目录存在
    const logsDir = path.join(__dirname, 'logs');
    if (!fs.existsSync(logsDir)) {
      fs.mkdirSync(logsDir, { recursive: true });
    }

    this.server = this.app.listen(this.port, () => {
      logger.info(`BSC RPC中继节点启动成功`, {
        port: this.port,
        upstreams: process.env.UPSTREAM_RPC_URLS?.split(',') || ['https://bsc-dataseed1.binance.org'],
        customResponses: this.enableCustomResponses
      });
    });

    // 优雅关闭
    process.on('SIGTERM', this.gracefulShutdown.bind(this));
    process.on('SIGINT', this.gracefulShutdown.bind(this));
  }

  // 优雅关闭
  gracefulShutdown() {
    logger.info('收到关闭信号，开始优雅关闭...');
    
    if (this.server) {
      this.server.close(() => {
        logger.info('服务器已关闭');
        process.exit(0);
      });
    } else {
      process.exit(0);
    }
  }
}

// 启动服务器
if (require.main === module) {
  const relay = new BSCRPCRelay();
  relay.start();
}

module.exports = BSCRPCRelay;
