/**
 * 区块链工具类
 * 处理BSC网络交互、合约部署、交易监听等
 */
const { ethers } = require('ethers');
const fs = require('fs');
const path = require('path');

class BlockchainUtils {
  constructor(networkConfig) {
    this.config = networkConfig;
    this.provider = new ethers.JsonRpcProvider(networkConfig.rpcUrl);
    this.wallets = {};
  }

  /**
   * 添加测试钱包
   */
  addWallet(name, privateKey) {
    this.wallets[name] = new ethers.Wallet(privateKey, this.provider);
    console.log(`🔑 添加钱包 ${name}: ${this.wallets[name].address}`);
  }

  /**
   * 获取钱包
   */
  getWallet(name) {
    if (!this.wallets[name]) {
      throw new Error(`钱包 ${name} 不存在`);
    }
    return this.wallets[name];
  }

  /**
   * 检查网络连接
   */
  async checkConnection() {
    try {
      const blockNumber = await this.provider.getBlockNumber();
      const network = await this.provider.getNetwork();
      
      console.log(`🌐 网络连接成功:`);
      console.log(`   网络: ${this.config.network}`);
      console.log(`   Chain ID: ${network.chainId}`);
      console.log(`   当前区块: ${blockNumber}`);
      
      return { blockNumber, chainId: network.chainId };
    } catch (error) {
      throw new Error(`网络连接失败: ${error.message}`);
    }
  }

  /**
   * 获取账户余额
   */
  async getBalance(address, tokenAddress = null) {
    try {
      if (!tokenAddress) {
        // 原生代币余额 (BNB)
        const balance = await this.provider.getBalance(address);
        return {
          balance: balance.toString(),
          formatted: ethers.formatEther(balance),
          symbol: 'BNB'
        };
      } else {
        // ERC20代币余额
        const tokenContract = new ethers.Contract(
          tokenAddress,
          ['function balanceOf(address) view returns (uint256)', 'function decimals() view returns (uint8)', 'function symbol() view returns (string)'],
          this.provider
        );
        
        const [balance, decimals, symbol] = await Promise.all([
          tokenContract.balanceOf(address),
          tokenContract.decimals(),
          tokenContract.symbol()
        ]);
        
        return {
          balance: balance.toString(),
          formatted: ethers.formatUnits(balance, decimals),
          symbol,
          decimals
        };
      }
    } catch (error) {
      throw new Error(`获取余额失败: ${error.message}`);
    }
  }

  /**
   * 发送原生代币
   */
  async sendNativeToken(fromWalletName, toAddress, amount) {
    try {
      const wallet = this.getWallet(fromWalletName);
      const tx = await wallet.sendTransaction({
        to: toAddress,
        value: ethers.parseEther(amount),
        gasLimit: this.config.gasSettings.gasLimit,
        gasPrice: this.config.gasSettings.gasPrice
      });

      console.log(`💸 发送 ${amount} BNB: ${tx.hash}`);
      
      const receipt = await tx.wait();
      console.log(`✅ 交易确认: 区块 ${receipt.blockNumber}`);
      
      return {
        txHash: tx.hash,
        blockNumber: receipt.blockNumber,
        gasUsed: receipt.gasUsed.toString()
      };
    } catch (error) {
      throw new Error(`发送原生代币失败: ${error.message}`);
    }
  }

  /**
   * 发送ERC20代币
   */
  async sendERC20Token(fromWalletName, tokenAddress, toAddress, amount, decimals = 18) {
    try {
      const wallet = this.getWallet(fromWalletName);
      const tokenContract = new ethers.Contract(
        tokenAddress,
        ['function transfer(address to, uint256 amount) returns (bool)'],
        wallet
      );

      const tx = await tokenContract.transfer(
        toAddress,
        ethers.parseUnits(amount, decimals)
      );

      console.log(`💸 发送 ${amount} Token: ${tx.hash}`);
      
      const receipt = await tx.wait();
      console.log(`✅ 交易确认: 区块 ${receipt.blockNumber}`);
      
      return {
        txHash: tx.hash,
        blockNumber: receipt.blockNumber,
        gasUsed: receipt.gasUsed.toString()
      };
    } catch (error) {
      throw new Error(`发送ERC20代币失败: ${error.message}`);
    }
  }

  /**
   * 部署合约
   */
  async deployContract(walletName, contractABI, contractBytecode, constructorArgs = []) {
    try {
      const wallet = this.getWallet(walletName);
      const factory = new ethers.ContractFactory(contractABI, contractBytecode, wallet);
      
      console.log(`🏗️  开始部署合约...`);
      const contract = await factory.deploy(...constructorArgs);
      
      console.log(`⏳ 等待部署确认: ${contract.target}`);
      await contract.waitForDeployment();
      
      console.log(`✅ 合约部署成功: ${contract.target}`);
      
      return {
        address: contract.target,
        deploymentTx: contract.deploymentTransaction()?.hash,
        contract
      };
    } catch (error) {
      throw new Error(`合约部署失败: ${error.message}`);
    }
  }

  /**
   * 监听合约事件
   */
  async listenToEvents(contractAddress, contractABI, eventName, callback, fromBlock = 'latest') {
    try {
      const contract = new ethers.Contract(contractAddress, contractABI, this.provider);
      
      console.log(`👂 开始监听事件 ${eventName} 从区块 ${fromBlock}`);
      
      contract.on(eventName, (...args) => {
        const event = args[args.length - 1]; // 最后一个参数是事件对象
        console.log(`📡 收到事件 ${eventName}:`, event);
        callback(event, ...args.slice(0, -1));
      });

      return contract;
    } catch (error) {
      throw new Error(`事件监听失败: ${error.message}`);
    }
  }

  /**
   * 等待交易确认
   */
  async waitForTransaction(txHash, confirmations = 1) {
    try {
      console.log(`⏳ 等待交易确认: ${txHash}`);
      const receipt = await this.provider.waitForTransaction(txHash, confirmations);
      console.log(`✅ 交易确认完成: 区块 ${receipt.blockNumber}`);
      return receipt;
    } catch (error) {
      throw new Error(`等待交易确认失败: ${error.message}`);
    }
  }

  /**
   * 获取交易详情
   */
  async getTransactionDetails(txHash) {
    try {
      const [tx, receipt] = await Promise.all([
        this.provider.getTransaction(txHash),
        this.provider.getTransactionReceipt(txHash)
      ]);
      
      return {
        transaction: tx,
        receipt: receipt,
        status: receipt?.status === 1 ? 'success' : 'failed'
      };
    } catch (error) {
      throw new Error(`获取交易详情失败: ${error.message}`);
    }
  }

  /**
   * 估算Gas费用
   */
  async estimateGas(fromAddress, toAddress, data = '0x', value = '0') {
    try {
      const gasLimit = await this.provider.estimateGas({
        from: fromAddress,
        to: toAddress,
        data,
        value
      });
      
      const gasPrice = await this.provider.getGasPrice();
      const totalCost = gasLimit * gasPrice;
      
      return {
        gasLimit: gasLimit.toString(),
        gasPrice: gasPrice.toString(),
        totalCost: totalCost.toString(),
        totalCostFormatted: ethers.formatEther(totalCost)
      };
    } catch (error) {
      throw new Error(`Gas估算失败: ${error.message}`);
    }
  }

  /**
   * 生成随机钱包
   */
  generateRandomWallet() {
    const wallet = ethers.Wallet.createRandom();
    return {
      address: wallet.address,
      privateKey: wallet.privateKey,
      mnemonic: wallet.mnemonic?.phrase
    };
  }
}

module.exports = { BlockchainUtils };
