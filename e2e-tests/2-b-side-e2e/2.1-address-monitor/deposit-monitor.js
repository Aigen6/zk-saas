/**
 * 充值地址监听模拟器
 * 监听BSC网络上的充值事件，模拟真实的区块链监听
 */
const colors = require('colors');
const { BlockchainUtils } = require('../../utils/blockchain-utils');
const { SaaSApiClient } = require('../../utils/api-client');
const { getTestConfig } = require('../../config/test-config');

class DepositMonitor {
  constructor() {
    this.config = getTestConfig();
    this.blockchain = new BlockchainUtils(this.config.blockchain);
    this.apiClient = new SaaSApiClient();
    this.isMonitoring = false;
    this.monitoredAddresses = new Set();
    this.webhookQueue = [];
  }

  /**
   * 添加监听地址
   */
  addAddress(address, enterpriseId, uid) {
    this.monitoredAddresses.add({
      address,
      enterpriseId,
      uid,
      addedAt: new Date()
    });
    console.log(colors.green(`📍 添加监听地址: ${address} (企业: ${enterpriseId}, 用户: ${uid})`));
  }

  /**
   * 开始监听充值
   */
  async startMonitoring() {
    if (this.isMonitoring) {
      console.log(colors.yellow('⚠️  监听器已经在运行中'));
      return;
    }

    console.log(colors.cyan('👂 开始监听充值事件...\n'));
    this.isMonitoring = true;

    try {
      // 检查网络连接
      await this.blockchain.checkConnection();

      // 监听新区块
      this.blockchain.provider.on('block', async (blockNumber) => {
        console.log(colors.gray(`📦 新区块: ${blockNumber}`));
        await this.checkBlockForDeposits(blockNumber);
      });

      // 监听待处理交易
      this.blockchain.provider.on('pending', (txHash) => {
        this.checkPendingTransaction(txHash);
      });

      console.log(colors.green('✅ 监听器启动成功'));
      console.log(`   监听地址数量: ${this.monitoredAddresses.size}`);
      console.log(`   网络: ${this.config.blockchain.network}`);
      console.log(`   Chain ID: ${this.config.blockchain.chainId}\n`);

      // 模拟定期检查
      this.startPeriodicCheck();

    } catch (error) {
      console.log(colors.red(`❌ 监听器启动失败: ${error.message}`));
      this.isMonitoring = false;
      throw error;
    }
  }

  /**
   * 检查区块中的充值交易
   */
  async checkBlockForDeposits(blockNumber) {
    try {
      const block = await this.blockchain.provider.getBlock(blockNumber, true);
      if (!block || !block.transactions) return;

      for (const tx of block.transactions) {
        await this.analyzeTransaction(tx, blockNumber);
      }
    } catch (error) {
      console.log(colors.red(`❌ 检查区块失败: ${error.message}`));
    }
  }

  /**
   * 分析交易是否为充值
   */
  async analyzeTransaction(tx, blockNumber) {
    try {
      // 检查是否是发送到我们监听的地址
      for (const monitoredAddr of this.monitoredAddresses) {
        if (tx.to && tx.to.toLowerCase() === monitoredAddr.address.toLowerCase()) {
          
          console.log(colors.green(`💰 发现充值交易!`));
          console.log(`   交易哈希: ${tx.hash}`);
          console.log(`   发送方: ${tx.from}`);
          console.log(`   接收方: ${tx.to}`);
          console.log(`   金额: ${this.blockchain.provider.formatter.formatEther(tx.value)} BNB`);
          console.log(`   区块: ${blockNumber}`);
          console.log(`   用户: ${monitoredAddr.uid}\n`);

          // 模拟发送Webhook通知
          await this.sendWebhookNotification({
            type: 'deposit',
            txHash: tx.hash,
            fromAddress: tx.from,
            toAddress: tx.to,
            amount: tx.value.toString(),
            tokenSymbol: 'BNB',
            chainId: this.config.blockchain.chainId,
            blockNumber,
            enterpriseId: monitoredAddr.enterpriseId,
            uid: monitoredAddr.uid,
            timestamp: new Date().toISOString()
          });

          // 检查是否触发自动归集
          await this.checkAutoCollectionTrigger(monitoredAddr, tx.value.toString());
        }
      }
    } catch (error) {
      console.log(colors.red(`❌ 分析交易失败: ${error.message}`));
    }
  }

  /**
   * 检查待处理交易
   */
  async checkPendingTransaction(txHash) {
    try {
      const tx = await this.blockchain.provider.getTransaction(txHash);
      if (!tx) return;

      // 检查是否涉及我们的监听地址
      for (const monitoredAddr of this.monitoredAddresses) {
        if (tx.to && tx.to.toLowerCase() === monitoredAddr.address.toLowerCase()) {
          console.log(colors.yellow(`⏳ 待处理充值: ${txHash.substring(0, 10)}... -> ${monitoredAddr.address}`));
        }
      }
    } catch (error) {
      // 忽略待处理交易的错误
    }
  }

  /**
   * 发送Webhook通知
   */
  async sendWebhookNotification(eventData) {
    try {
      this.webhookQueue.push(eventData);
      
      console.log(colors.blue('📨 模拟Webhook推送:'));
      console.log(`   事件类型: ${eventData.type}`);
      console.log(`   企业ID: ${eventData.enterpriseId}`);
      console.log(`   用户ID: ${eventData.uid}`);
      console.log(`   交易哈希: ${eventData.txHash}`);
      console.log(`   金额: ${eventData.amount}\n`);

      // 这里可以实际调用企业的Webhook URL
      // 暂时只是记录到队列中
      
    } catch (error) {
      console.log(colors.red(`❌ Webhook推送失败: ${error.message}`));
    }
  }

  /**
   * 检查自动归集触发条件
   */
  async checkAutoCollectionTrigger(monitoredAddr, depositAmount) {
    try {
      console.log(colors.yellow('🔍 检查自动归集触发条件...'));
      
      // 获取当前余额
      const balance = await this.blockchain.getBalance(monitoredAddr.address);
      console.log(`   当前余额: ${balance.formatted} ${balance.symbol}`);
      
      // 模拟检查归集策略
      const balanceWei = BigInt(balance.balance);
      const thresholdWei = BigInt('500000000000000000'); // 0.5 BNB
      
      if (balanceWei >= thresholdWei) {
        console.log(colors.green('✅ 触发自动归集条件!'));
        console.log(`   余额 ${balance.formatted} BNB >= 阈值 0.5 BNB`);
        
        // 通知归集模拟器
        await this.triggerAutoCollection(monitoredAddr, balance);
      } else {
        console.log(colors.gray(`   余额未达到归集阈值 (${balance.formatted} < 0.5 BNB)`));
      }
      
    } catch (error) {
      console.log(colors.red(`❌ 检查归集条件失败: ${error.message}`));
    }
  }

  /**
   * 触发自动归集
   */
  async triggerAutoCollection(monitoredAddr, balance) {
    console.log(colors.blue('🔄 触发自动归集...'));
    
    // 这里可以调用归集模拟器
    // 或者直接通过API触发归集
    const collectionData = {
      fromAddress: monitoredAddr.address,
      enterpriseId: monitoredAddr.enterpriseId,
      uid: monitoredAddr.uid,
      balance: balance.balance,
      triggerReason: 'amount_threshold',
      timestamp: new Date().toISOString()
    };

    console.log(colors.green('📋 归集数据准备完成:'));
    console.log(JSON.stringify(collectionData, null, 2));
  }

  /**
   * 定期检查
   */
  startPeriodicCheck() {
    setInterval(async () => {
      if (!this.isMonitoring) return;

      try {
        // 检查所有监听地址的余额
        for (const monitoredAddr of this.monitoredAddresses) {
          const balance = await this.blockchain.getBalance(monitoredAddr.address);
          
          if (parseFloat(balance.formatted) > 0) {
            console.log(colors.blue(`💰 地址余额: ${monitoredAddr.address.substring(0, 10)}... = ${balance.formatted} ${balance.symbol}`));
          }
        }

        // 显示Webhook队列状态
        if (this.webhookQueue.length > 0) {
          console.log(colors.blue(`📨 Webhook队列: ${this.webhookQueue.length} 个待处理事件`));
        }

      } catch (error) {
        console.log(colors.red(`❌ 定期检查失败: ${error.message}`));
      }
    }, this.config.monitoring.pollInterval);
  }

  /**
   * 停止监听
   */
  stopMonitoring() {
    this.isMonitoring = false;
    this.blockchain.provider.removeAllListeners();
    console.log(colors.yellow('⏹️  监听器已停止'));
  }

  /**
   * 获取统计信息
   */
  getStats() {
    return {
      isMonitoring: this.isMonitoring,
      monitoredAddressCount: this.monitoredAddresses.size,
      webhookQueueSize: this.webhookQueue.length,
      uptime: Date.now() - this.startTime
    };
  }
}

// 命令行执行
if (require.main === module) {
  const monitor = new DepositMonitor();
  
  // 添加一些测试地址
  monitor.addAddress('0x1234567890123456789012345678901234567890', 'enterprise_001', 'user_001');
  monitor.addAddress('0x9876543210987654321098765432109876543210', 'enterprise_001', 'user_002');

  // 开始监听
  monitor.startMonitoring().then(() => {
    console.log(colors.green('🎉 充值监听器启动完成！'));
    
    // 优雅退出
    process.on('SIGINT', () => {
      console.log(colors.yellow('\n📊 监听统计:'));
      console.log(JSON.stringify(monitor.getStats(), null, 2));
      monitor.stopMonitoring();
      process.exit(0);
    });
  });
}

module.exports = { DepositMonitor };
