/**
 * 区块链事件监听器
 * 监听合约事件，如充值、归集、提现等
 */
const colors = require('colors');
const { BlockchainUtils } = require('../../utils/blockchain-utils');
const { getTestConfig } = require('../../config/test-config');
const fs = require('fs');
const path = require('path');

class EventListener {
  constructor() {
    this.config = getTestConfig();
    this.blockchain = new BlockchainUtils(this.config.blockchain);
    this.eventSubscriptions = new Map();
    this.eventHistory = [];
    this.isListening = false;
  }

  /**
   * 添加合约事件监听
   */
  async addContractEventListener(contractAddress, contractABI, eventName, callback) {
    try {
      console.log(colors.yellow(`👂 添加事件监听: ${eventName} @ ${contractAddress.substring(0, 10)}...`));

      const contract = await this.blockchain.listenToEvents(
        contractAddress,
        contractABI,
        eventName,
        (event, ...args) => {
          this.handleContractEvent(eventName, event, args);
          if (callback) callback(event, args);
        }
      );

      this.eventSubscriptions.set(`${contractAddress}-${eventName}`, {
        contract,
        contractAddress,
        eventName,
        listeningSince: new Date()
      });

      console.log(colors.green(`✅ 事件监听已设置: ${eventName}`));

    } catch (error) {
      console.log(colors.red(`❌ 设置事件监听失败: ${error.message}`));
      throw error;
    }
  }

  /**
   * 处理合约事件
   */
  handleContractEvent(eventName, event, args) {
    const eventData = {
      eventName,
      blockNumber: event.blockNumber,
      transactionHash: event.transactionHash,
      address: event.address,
      timestamp: new Date(),
      args: args,
      raw: event
    };

    this.eventHistory.push(eventData);

    console.log(colors.green(`🎉 收到合约事件: ${eventName}`));
    console.log(`   合约地址: ${event.address}`);
    console.log(`   交易哈希: ${event.transactionHash}`);
    console.log(`   区块号: ${event.blockNumber}`);
    console.log(`   事件参数: ${JSON.stringify(args, null, 2)}\n`);

    // 根据事件类型执行不同的处理
    this.processEventByType(eventName, eventData);
  }

  /**
   * 根据事件类型处理
   */
  processEventByType(eventName, eventData) {
    switch (eventName) {
      case 'Deposit':
      case 'DepositReceived':
        this.handleDepositEvent(eventData);
        break;
        
      case 'Collection':
      case 'CollectionExecuted':
        this.handleCollectionEvent(eventData);
        break;
        
      case 'Withdrawal':
      case 'WithdrawalExecuted':
        this.handleWithdrawalEvent(eventData);
        break;
        
      case 'EnterpriseCreated':
        this.handleEnterpriseCreatedEvent(eventData);
        break;
        
      case 'WalletCreated':
        this.handleWalletCreatedEvent(eventData);
        break;
        
      default:
        console.log(colors.blue(`🔔 未知事件类型: ${eventName}`));
    }
  }

  /**
   * 处理充值事件
   */
  handleDepositEvent(eventData) {
    console.log(colors.green('💰 检测到充值事件:'));
    
    if (eventData.args.length >= 3) {
      const [from, to, amount] = eventData.args;
      console.log(`   发送方: ${from}`);
      console.log(`   接收方: ${to}`);
      console.log(`   金额: ${amount.toString()}`);
    }

    // 可以在这里触发Webhook通知
    this.triggerWebhookNotification('deposit', eventData);
  }

  /**
   * 处理归集事件
   */
  handleCollectionEvent(eventData) {
    console.log(colors.blue('🔄 检测到归集事件:'));
    
    if (eventData.args.length >= 3) {
      const [from, to, amount] = eventData.args;
      console.log(`   源地址: ${from}`);
      console.log(`   目标地址: ${to}`);
      console.log(`   归集金额: ${amount.toString()}`);
    }

    this.triggerWebhookNotification('collection', eventData);
  }

  /**
   * 处理提现事件
   */
  handleWithdrawalEvent(eventData) {
    console.log(colors.cyan('💸 检测到提现事件:'));
    
    if (eventData.args.length >= 3) {
      const [from, to, amount] = eventData.args;
      console.log(`   源地址: ${from}`);
      console.log(`   目标地址: ${to}`);
      console.log(`   提现金额: ${amount.toString()}`);
    }

    this.triggerWebhookNotification('withdrawal', eventData);
  }

  /**
   * 处理企业创建事件
   */
  handleEnterpriseCreatedEvent(eventData) {
    console.log(colors.magenta('🏢 检测到企业创建事件:'));
    
    if (eventData.args.length >= 2) {
      const [enterpriseId, contractAddress] = eventData.args;
      console.log(`   企业ID: ${enterpriseId}`);
      console.log(`   合约地址: ${contractAddress}`);
    }
  }

  /**
   * 处理钱包创建事件
   */
  handleWalletCreatedEvent(eventData) {
    console.log(colors.cyan('👛 检测到钱包创建事件:'));
    
    if (eventData.args.length >= 3) {
      const [user, walletAddress, enterpriseId] = eventData.args;
      console.log(`   用户: ${user}`);
      console.log(`   钱包地址: ${walletAddress}`);
      console.log(`   企业ID: ${enterpriseId}`);
    }
  }

  /**
   * 触发Webhook通知
   */
  triggerWebhookNotification(eventType, eventData) {
    const webhookData = {
      type: eventType,
      timestamp: eventData.timestamp.toISOString(),
      blockNumber: eventData.blockNumber,
      transactionHash: eventData.transactionHash,
      contractAddress: eventData.address,
      chainId: this.config.blockchain.chainId,
      args: eventData.args
    };

    console.log(colors.blue('📨 触发Webhook通知:'));
    console.log(JSON.stringify(webhookData, null, 2));
    console.log();

    // 这里可以实际发送HTTP请求到企业的Webhook URL
    // 暂时只记录到控制台
  }

  /**
   * 开始监听所有合约事件
   */
  async startListening() {
    console.log(colors.cyan('🎧 开始监听区块链事件...\n'));

    try {
      // 检查网络连接
      await this.blockchain.checkConnection();

      this.isListening = true;

      // 监听Factory合约事件
      await this.setupFactoryEventListeners();

      // 监听Enterprise合约事件
      await this.setupEnterpriseEventListeners();

      // 监听通用转账事件
      await this.setupTransferEventListeners();

      console.log(colors.green(`✅ 事件监听已启动，监听 ${this.eventSubscriptions.size} 个事件\n`));

    } catch (error) {
      console.log(colors.red(`❌ 事件监听启动失败: ${error.message}`));
      this.isListening = false;
      throw error;
    }
  }

  /**
   * 设置Factory合约事件监听
   */
  async setupFactoryEventListeners() {
    // 这里需要Factory合约地址和ABI
    // 暂时使用模拟数据
    console.log(colors.yellow('🏭 设置Factory合约事件监听...'));
    
    const factoryABI = [
      'event EnterpriseCreated(bytes32 indexed enterpriseId, address indexed contractAddress)',
      'event WalletCreated(address indexed user, address indexed walletAddress, bytes32 indexed enterpriseId)'
    ];

    // 如果有Factory地址，则设置监听
    const factoryAddress = this.config.blockchain.contractAddresses?.factory;
    if (factoryAddress) {
      await this.addContractEventListener(factoryAddress, factoryABI, 'EnterpriseCreated');
      await this.addContractEventListener(factoryAddress, factoryABI, 'WalletCreated');
    } else {
      console.log(colors.gray('   跳过Factory事件监听（地址未配置）'));
    }
  }

  /**
   * 设置Enterprise合约事件监听
   */
  async setupEnterpriseEventListeners() {
    console.log(colors.yellow('🏢 设置Enterprise合约事件监听...'));
    
    const enterpriseABI = [
      'event DepositReceived(address indexed from, address indexed to, uint256 amount)',
      'event CollectionExecuted(address indexed from, address indexed to, uint256 amount)',
      'event WithdrawalExecuted(address indexed from, address indexed to, uint256 amount)'
    ];

    // 如果有Enterprise地址，则设置监听
    const enterpriseAddress = this.config.blockchain.contractAddresses?.enterprise;
    if (enterpriseAddress) {
      await this.addContractEventListener(enterpriseAddress, enterpriseABI, 'DepositReceived');
      await this.addContractEventListener(enterpriseAddress, enterpriseABI, 'CollectionExecuted');
      await this.addContractEventListener(enterpriseAddress, enterpriseABI, 'WithdrawalExecuted');
    } else {
      console.log(colors.gray('   跳过Enterprise事件监听（地址未配置）'));
    }
  }

  /**
   * 设置通用转账事件监听
   */
  async setupTransferEventListeners() {
    console.log(colors.yellow('💸 设置通用转账事件监听...'));
    
    // 监听原生代币转账（通过区块扫描）
    this.blockchain.provider.on('block', async (blockNumber) => {
      try {
        await this.scanBlockForTransfers(blockNumber);
      } catch (error) {
        console.log(colors.red(`❌ 扫描区块转账失败: ${error.message}`));
      }
    });

    console.log(colors.green('✅ 通用转账监听已设置'));
  }

  /**
   * 扫描区块中的转账
   */
  async scanBlockForTransfers(blockNumber) {
    try {
      const block = await this.blockchain.provider.getBlock(blockNumber, true);
      if (!block || !block.transactions) return;

      let transferCount = 0;
      
      for (const tx of block.transactions) {
        // 检查是否涉及我们监听的地址
        for (const [address, info] of this.blockchain.monitoredAddresses || []) {
          if (tx.to && tx.to.toLowerCase() === address.toLowerCase() && tx.value > 0n) {
            transferCount++;
            
            console.log(colors.green(`💰 检测到转账: ${tx.hash.substring(0, 10)}...`));
            console.log(`   金额: ${this.blockchain.provider.formatter.formatEther(tx.value)} BNB`);
            console.log(`   目标: ${info.label || address.substring(0, 10) + '...'}`);
          }
        }
      }

      if (transferCount > 0) {
        console.log(colors.blue(`📦 区块 ${blockNumber}: 发现 ${transferCount} 个相关转账\n`));
      }

    } catch (error) {
      // 忽略扫描错误，避免日志过多
    }
  }

  /**
   * 停止所有事件监听
   */
  stopListening() {
    console.log(colors.yellow('⏹️  停止事件监听...'));
    
    for (const [key, subscription] of this.eventSubscriptions) {
      try {
        subscription.contract.removeAllListeners();
        console.log(colors.gray(`   停止监听: ${subscription.eventName}`));
      } catch (error) {
        console.log(colors.red(`❌ 停止监听失败: ${key}`));
      }
    }

    this.eventSubscriptions.clear();
    this.isListening = false;
    
    console.log(colors.green('✅ 所有事件监听已停止'));
  }

  /**
   * 获取事件统计
   */
  getEventStats() {
    const eventCounts = {};
    
    for (const event of this.eventHistory) {
      eventCounts[event.eventName] = (eventCounts[event.eventName] || 0) + 1;
    }

    return {
      totalEvents: this.eventHistory.length,
      activeSubscriptions: this.eventSubscriptions.size,
      eventCounts,
      isListening: this.isListening
    };
  }

  /**
   * 导出事件历史
   */
  exportEventHistory(filePath) {
    const historyData = {
      exportTime: new Date().toISOString(),
      network: this.config.blockchain.network,
      chainId: this.config.blockchain.chainId,
      stats: this.getEventStats(),
      events: this.eventHistory
    };

    fs.writeFileSync(filePath, JSON.stringify(historyData, null, 2));
    console.log(colors.green(`✅ 事件历史已导出: ${filePath}`));
    
    return filePath;
  }

  /**
   * 打印事件统计
   */
  printEventStats() {
    const stats = this.getEventStats();
    
    console.log(colors.cyan('\n📊 事件监听统计:'));
    console.log(`   总事件数: ${stats.totalEvents}`);
    console.log(`   活跃监听: ${stats.activeSubscriptions}`);
    console.log(`   监听状态: ${stats.isListening ? colors.green('运行中') : colors.red('已停止')}`);
    
    if (Object.keys(stats.eventCounts).length > 0) {
      console.log('   事件分布:');
      for (const [eventName, count] of Object.entries(stats.eventCounts)) {
        console.log(`     ${eventName}: ${count} 次`);
      }
    }
    
    console.log();
  }
}

// 命令行执行
if (require.main === module) {
  const listener = new EventListener();

  async function runEventListener() {
    try {
      console.log(colors.cyan('🎧 启动区块链事件监听器...\n'));

      // 开始监听
      await listener.startListening();

      // 定期显示统计
      const statsInterval = setInterval(() => {
        if (listener.isListening) {
          listener.printEventStats();
        }
      }, 30000); // 30秒显示一次

      // 优雅退出
      process.on('SIGINT', () => {
        console.log(colors.yellow('\n📊 最终事件统计:'));
        listener.printEventStats();
        
        // 导出事件历史
        const historyPath = path.join(__dirname, `event-history-${Date.now()}.json`);
        listener.exportEventHistory(historyPath);
        
        clearInterval(statsInterval);
        listener.stopListening();
        process.exit(0);
      });

      console.log(colors.blue('按 Ctrl+C 停止事件监听'));

    } catch (error) {
      console.log(colors.red(`❌ 事件监听器启动失败: ${error.message}`));
      process.exit(1);
    }
  }

  runEventListener();
}

module.exports = { EventListener };
