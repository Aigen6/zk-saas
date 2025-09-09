const fs = require('fs');
const path = require('path');
const logger = require('./logger');
const ERC20Utils = require('./erc20-utils');

class CustomResponseHandler {
  constructor(configPath) {
    this.configPath = configPath;
    this.customData = {};
    this.erc20Utils = new ERC20Utils();
    this.loadConfig();
    
    // 监听配置文件变化
    this.watchConfig();
  }

  // 加载配置文件
  loadConfig() {
    try {
      if (fs.existsSync(this.configPath)) {
        const configContent = fs.readFileSync(this.configPath, 'utf8');
        this.customData = JSON.parse(configContent);
        logger.info(`已加载自定义配置: ${this.configPath}`);
      } else {
        logger.warn(`自定义配置文件不存在: ${this.configPath}`);
        this.customData = { customAddresses: {}, customTransactions: {}, customBlocks: {}, erc20Contracts: {} };
      }
    } catch (error) {
      logger.error(`加载自定义配置失败: ${error.message}`);
      this.customData = { customAddresses: {}, customTransactions: {}, customBlocks: {}, erc20Contracts: {} };
    }
  }

  // 监听配置文件变化
  watchConfig() {
    if (fs.existsSync(this.configPath)) {
      fs.watchFile(this.configPath, (curr, prev) => {
        logger.info('检测到配置文件变化，重新加载...');
        this.loadConfig();
      });
    }
  }

  // 检查是否需要自定义响应
  shouldCustomHandle(method, params) {
    if (!this.customData) return false;

    switch (method) {
      case 'eth_getBalance':
      case 'eth_getTransactionCount':
      case 'eth_getCode':
      case 'eth_getStorageAt':
        return params[0] && this.customData.customAddresses && 
               this.customData.customAddresses[params[0].toLowerCase()];
      
      case 'eth_getTransactionByHash':
        return params[0] && this.customData.customTransactions && 
               this.customData.customTransactions[params[0].toLowerCase()];
      
      case 'eth_getBlockByNumber':
      case 'eth_getBlockByHash':
        const blockIdentifier = params[0];
        return this.customData.customBlocks && 
               this.customData.customBlocks[blockIdentifier];
      
      case 'eth_call':
        return this.shouldHandleERC20Call(params);
      
      default:
        return false;
    }
  }

  // 处理自定义响应
  handleCustomResponse(method, params, id) {
    try {
      switch (method) {
        case 'eth_getBalance':
          return this.handleGetBalance(params, id);
        
        case 'eth_getTransactionCount':
          return this.handleGetTransactionCount(params, id);
        
        case 'eth_getCode':
          return this.handleGetCode(params, id);
        
        case 'eth_getStorageAt':
          return this.handleGetStorageAt(params, id);
        
        case 'eth_getTransactionByHash':
          return this.handleGetTransactionByHash(params, id);
        
        case 'eth_getBlockByNumber':
        case 'eth_getBlockByHash':
          return this.handleGetBlock(params, id);
        
        case 'eth_call':
          return this.handleERC20Call(params, id);
        
        default:
          return null;
      }
    } catch (error) {
      logger.error(`处理自定义响应失败: ${error.message}`, { method, params });
      return {
        jsonrpc: '2.0',
        id,
        error: {
          code: -32603,
          message: '内部错误'
        }
      };
    }
  }

  // 处理余额查询
  handleGetBalance(params, id) {
    const address = params[0]?.toLowerCase();
    const customAddress = this.customData.customAddresses[address];
    
    if (customAddress) {
      logger.info(`返回自定义余额`, { address, balance: customAddress.balance });
      return {
        jsonrpc: '2.0',
        id,
        result: customAddress.balance || '0x0'
      };
    }
    
    return null;
  }

  // 处理nonce查询
  handleGetTransactionCount(params, id) {
    const address = params[0]?.toLowerCase();
    const customAddress = this.customData.customAddresses[address];
    
    if (customAddress) {
      logger.info(`返回自定义nonce`, { address, nonce: customAddress.nonce });
      return {
        jsonrpc: '2.0',
        id,
        result: customAddress.nonce || '0x0'
      };
    }
    
    return null;
  }

  // 处理合约代码查询
  handleGetCode(params, id) {
    const address = params[0]?.toLowerCase();
    const customAddress = this.customData.customAddresses[address];
    
    if (customAddress) {
      logger.info(`返回自定义代码`, { address, hasCode: !!customAddress.code });
      return {
        jsonrpc: '2.0',
        id,
        result: customAddress.code || '0x'
      };
    }
    
    return null;
  }

  // 处理存储查询
  handleGetStorageAt(params, id) {
    const address = params[0]?.toLowerCase();
    const position = params[1];
    const customAddress = this.customData.customAddresses[address];
    
    if (customAddress && customAddress.storage) {
      const value = customAddress.storage[position] || '0x0000000000000000000000000000000000000000000000000000000000000000';
      logger.info(`返回自定义存储`, { address, position, value });
      return {
        jsonrpc: '2.0',
        id,
        result: value
      };
    }
    
    return null;
  }

  // 处理交易查询
  handleGetTransactionByHash(params, id) {
    const txHash = params[0]?.toLowerCase();
    const customTx = this.customData.customTransactions[txHash];
    
    if (customTx) {
      logger.info(`返回自定义交易`, { txHash });
      return {
        jsonrpc: '2.0',
        id,
        result: customTx
      };
    }
    
    return null;
  }

  // 处理区块查询
  handleGetBlock(params, id) {
    const blockIdentifier = params[0];
    const customBlock = this.customData.customBlocks[blockIdentifier];
    
    if (customBlock) {
      logger.info(`返回自定义区块`, { blockIdentifier });
      return {
        jsonrpc: '2.0',
        id,
        result: customBlock
      };
    }
    
    return null;
  }

  // 添加自定义地址
  addCustomAddress(address, data) {
    if (!this.customData.customAddresses) {
      this.customData.customAddresses = {};
    }
    
    this.customData.customAddresses[address.toLowerCase()] = data;
    this.saveConfig();
    logger.info(`添加自定义地址`, { address, data });
  }

  // 删除自定义地址
  removeCustomAddress(address) {
    if (this.customData.customAddresses) {
      delete this.customData.customAddresses[address.toLowerCase()];
      this.saveConfig();
      logger.info(`删除自定义地址`, { address });
    }
  }

  // 保存配置
  saveConfig() {
    try {
      const configDir = path.dirname(this.configPath);
      if (!fs.existsSync(configDir)) {
        fs.mkdirSync(configDir, { recursive: true });
      }
      
      fs.writeFileSync(this.configPath, JSON.stringify(this.customData, null, 2));
      logger.info(`保存自定义配置成功: ${this.configPath}`);
    } catch (error) {
      logger.error(`保存自定义配置失败: ${error.message}`);
    }
  }

  // 检查是否需要处理ERC20调用
  shouldHandleERC20Call(params) {
    if (!params || params.length === 0) {
      return false;
    }

    const callData = params[0];
    if (!callData || !callData.to || !callData.data) {
      return false;
    }

    const contractAddress = callData.to.toLowerCase();
    const inputData = callData.data;

    // 检查是否是配置的ERC20合约
    if (!this.customData.erc20Contracts || !this.customData.erc20Contracts[contractAddress]) {
      return false;
    }

    // 检查是否是ERC20方法调用
    return this.erc20Utils.isERC20Call(contractAddress, inputData);
  }

  // 处理ERC20合约调用
  handleERC20Call(params, id) {
    try {
      const callData = params[0];
      const contractAddress = callData.to.toLowerCase();
      const inputData = callData.data;

      const contract = this.customData.erc20Contracts[contractAddress];
      if (!contract) {
        return null;
      }

      const parsedCall = this.erc20Utils.parseCallData(inputData);
      if (!parsedCall) {
        return null;
      }

      logger.info(`处理ERC20调用`, { 
        contract: contractAddress, 
        method: parsedCall.method, 
        params: parsedCall.params 
      });

      let result;
      switch (parsedCall.method) {
        case 'balanceOf':
          result = this.handleBalanceOf(contract, parsedCall.params[0]);
          break;
        case 'allowance':
          result = this.handleAllowance(contract, parsedCall.params[0], parsedCall.params[1]);
          break;
        case 'name':
          result = this.erc20Utils.encodeStringReturnValue(contract.name || '');
          break;
        case 'symbol':
          result = this.erc20Utils.encodeStringReturnValue(contract.symbol || '');
          break;
        case 'decimals':
          result = this.erc20Utils.encodeReturnValue(contract.decimals || 18);
          break;
        case 'totalSupply':
          result = this.erc20Utils.encodeReturnValue(contract.totalSupply || '0x0');
          break;
        default:
          return null;
      }

      return {
        jsonrpc: '2.0',
        id,
        result
      };

    } catch (error) {
      logger.error(`处理ERC20调用失败: ${error.message}`, { params });
      return null;
    }
  }

  // 处理balanceOf调用
  handleBalanceOf(contract, address) {
    const userAddress = address.toLowerCase();
    const balance = contract.balances && contract.balances[userAddress] || '0x0';
    
    logger.info(`返回ERC20余额`, { 
      contract: contract.symbol, 
      address: userAddress, 
      balance 
    });
    
    return this.erc20Utils.encodeReturnValue(balance);
  }

  // 处理allowance调用
  handleAllowance(contract, owner, spender) {
    const ownerAddress = owner.toLowerCase();
    const spenderAddress = spender.toLowerCase();
    
    const allowance = contract.allowances && 
                     contract.allowances[ownerAddress] && 
                     contract.allowances[ownerAddress][spenderAddress] || '0x0';
    
    logger.info(`返回ERC20授权额度`, { 
      contract: contract.symbol, 
      owner: ownerAddress, 
      spender: spenderAddress, 
      allowance 
    });
    
    return this.erc20Utils.encodeReturnValue(allowance);
  }

  // 添加ERC20合约配置
  addERC20Contract(contractAddress, contractData) {
    if (!this.customData.erc20Contracts) {
      this.customData.erc20Contracts = {};
    }
    
    this.customData.erc20Contracts[contractAddress.toLowerCase()] = contractData;
    this.saveConfig();
    logger.info(`添加ERC20合约配置`, { contractAddress, contractData });
  }

  // 更新ERC20余额
  updateERC20Balance(contractAddress, userAddress, balance) {
    const contract = this.customData.erc20Contracts && 
                    this.customData.erc20Contracts[contractAddress.toLowerCase()];
    
    if (!contract) {
      logger.warn(`ERC20合约不存在: ${contractAddress}`);
      return false;
    }

    if (!contract.balances) {
      contract.balances = {};
    }

    contract.balances[userAddress.toLowerCase()] = balance;
    this.saveConfig();
    
    logger.info(`更新ERC20余额`, { 
      contract: contractAddress, 
      user: userAddress, 
      balance 
    });
    
    return true;
  }

  // 删除ERC20合约配置
  removeERC20Contract(contractAddress) {
    if (this.customData.erc20Contracts) {
      delete this.customData.erc20Contracts[contractAddress.toLowerCase()];
      this.saveConfig();
      logger.info(`删除ERC20合约配置`, { contractAddress });
    }
  }

  // 获取所有自定义数据
  getCustomData() {
    return this.customData;
  }
}

module.exports = CustomResponseHandler;
