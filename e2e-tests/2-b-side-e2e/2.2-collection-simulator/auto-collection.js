/**
 * 自动归集模拟器
 * 模拟自动归集策略的触发和执行
 */
const colors = require('colors');
const { BlockchainUtils } = require('../../utils/blockchain-utils');
const { SaaSApiClient } = require('../../utils/api-client');
const { getTestConfig } = require('../../config/test-config');
const cliProgress = require('cli-progress');

class AutoCollectionSimulator {
  constructor() {
    this.config = getTestConfig();
    this.blockchain = new BlockchainUtils(this.config.blockchain);
    this.apiClient = new SaaSApiClient();
    this.collectionStrategies = [];
    this.isRunning = false;
  }

  /**
   * 初始化企业认证
   */
  async initializeAuth(apiKey, apiSecret) {
    this.apiClient.setEnterpriseAuth(apiKey, apiSecret);
    console.log(colors.green('✅ 企业认证已设置'));
  }

  /**
   * 配置归集策略
   */
  async configureCollectionStrategy(strategyConfig) {
    try {
      console.log(colors.yellow('⚙️  配置自动归集策略...'));
      
      const result = await this.apiClient.configAutoCollection(strategyConfig, this.privateKey);
      
      if (result.success) {
        this.collectionStrategies.push(result.data);
        console.log(colors.green('✅ 归集策略配置成功:'));
        console.log(`   目标地址: ${result.data.targetAddress}`);
        console.log(`   策略数量: ${result.data.strategies.length}`);
        console.log(`   状态: ${result.data.enabled ? '启用' : '禁用'}\n`);
      } else {
        throw new Error(result.message);
      }

      return result;
    } catch (error) {
      console.log(colors.red(`❌ 配置归集策略失败: ${error.message}`));
      throw error;
    }
  }

  /**
   * 模拟归集触发检查
   */
  async checkCollectionTriggers() {
    console.log(colors.yellow('🔍 检查归集触发条件...'));

    for (const strategy of this.collectionStrategies) {
      for (const strategyItem of strategy.strategies) {
        await this.evaluateStrategy(strategy, strategyItem);
      }
    }
  }

  /**
   * 评估单个策略
   */
  async evaluateStrategy(collectionConfig, strategy) {
    try {
      console.log(colors.blue(`📋 评估策略: ${strategy.tokenSymbol} on Chain ${strategy.chainId}`));

      // 模拟获取用户地址池
      const addressPools = await this.apiClient.getAddressPools(strategy.chainId);
      
      if (!addressPools.success) {
        console.log(colors.red(`❌ 获取地址池失败: ${addressPools.message}`));
        return;
      }

      const addresses = addressPools.data.addresses;
      console.log(`   地址池数量: ${addresses.length}`);

      // 检查每个地址的余额
      const triggerAddresses = [];
      
      for (const addr of addresses.slice(0, 3)) { // 限制检查数量
        try {
          const balance = await this.blockchain.getBalance(
            addr.address,
            strategy.tokenId === '0x01' ? null : this.config.blockchain.testTokens.USDT
          );

          const balanceAmount = parseFloat(balance.formatted);
          const threshold = parseFloat(strategy.threshold);

          console.log(`   ${addr.address.substring(0, 10)}...: ${balance.formatted} ${balance.symbol}`);

          if (balanceAmount >= threshold) {
            triggerAddresses.push({
              ...addr,
              balance: balance.balance,
              balanceFormatted: balance.formatted,
              symbol: balance.symbol
            });
          }
        } catch (balanceError) {
          console.log(colors.gray(`   ${addr.address.substring(0, 10)}...: 余额查询失败`));
        }
      }

      // 执行归集
      if (triggerAddresses.length > 0) {
        await this.executeCollection(collectionConfig, strategy, triggerAddresses);
      } else {
        console.log(colors.gray(`   无地址达到归集阈值 ${strategy.threshold} ${strategy.tokenSymbol}`));
      }

    } catch (error) {
      console.log(colors.red(`❌ 策略评估失败: ${error.message}`));
    }
  }

  /**
   * 执行归集操作
   */
  async executeCollection(collectionConfig, strategy, triggerAddresses) {
    console.log(colors.green(`🔄 执行自动归集:`));
    console.log(`   触发地址数量: ${triggerAddresses.length}`);
    console.log(`   目标地址: ${collectionConfig.targetAddress}`);
    console.log(`   代币: ${strategy.tokenSymbol}\n`);

    const progressBar = new cliProgress.SingleBar({
      format: '归集进度 |{bar}| {percentage}% | {value}/{total} 地址',
      barCompleteChar: '\u2588',
      barIncompleteChar: '\u2591',
      hideCursor: true
    });

    progressBar.start(triggerAddresses.length, 0);

    for (let i = 0; i < triggerAddresses.length; i++) {
      const addr = triggerAddresses[i];
      
      try {
        // 模拟归集交易
        const collectionResult = await this.simulateCollectionTransaction(
          addr,
          collectionConfig.targetAddress,
          strategy
        );

        if (collectionResult.success) {
          console.log(colors.green(`\n✅ 归集成功: ${addr.address.substring(0, 10)}...`));
          console.log(`   交易哈希: ${collectionResult.txHash}`);
          console.log(`   归集金额: ${collectionResult.amount}`);
          console.log(`   Gas费用: ${collectionResult.gasFee}\n`);

          // 发送归集完成Webhook
          await this.sendCollectionWebhook(collectionResult, addr, strategy);
        }

      } catch (error) {
        console.log(colors.red(`\n❌ 归集失败: ${addr.address.substring(0, 10)}... - ${error.message}\n`));
      }

      progressBar.update(i + 1);
      await this.sleep(1000); // 避免过快执行
    }

    progressBar.stop();
    console.log(colors.green(`\n🎉 归集批次执行完成！`));
  }

  /**
   * 模拟归集交易
   */
  async simulateCollectionTransaction(fromAddr, targetAddress, strategy) {
    // 模拟交易执行
    const mockTxHash = '0x' + require('crypto').randomBytes(32).toString('hex');
    const gasUsed = Math.floor(Math.random() * 50000) + 21000;
    const gasPrice = this.config.blockchain.gasSettings.gasPrice;
    const gasFee = (BigInt(gasUsed) * BigInt(gasPrice)).toString();

    // 模拟交易延迟
    await this.sleep(2000 + Math.random() * 3000);

    return {
      success: true,
      txHash: mockTxHash,
      fromAddress: fromAddr.address,
      toAddress: targetAddress,
      amount: fromAddr.balanceFormatted,
      symbol: fromAddr.symbol,
      gasUsed,
      gasPrice,
      gasFee,
      blockNumber: await this.blockchain.provider.getBlockNumber() + 1
    };
  }

  /**
   * 发送归集完成Webhook
   */
  async sendCollectionWebhook(collectionResult, addr, strategy) {
    const webhookData = {
      type: 'collection',
      txHash: collectionResult.txHash,
      fromAddress: collectionResult.fromAddress,
      toAddress: collectionResult.toAddress,
      amount: collectionResult.amount,
      tokenSymbol: strategy.tokenSymbol,
      chainId: strategy.chainId,
      uid: addr.uid,
      timestamp: new Date().toISOString()
    };

    console.log(colors.blue('📨 归集Webhook推送:'));
    console.log(JSON.stringify(webhookData, null, 2));
  }

  /**
   * 开始自动归集监控
   */
  async startAutoCollection() {
    if (this.isRunning) {
      console.log(colors.yellow('⚠️  归集器已经在运行中'));
      return;
    }

    console.log(colors.cyan('🤖 启动自动归集监控...\n'));
    this.isRunning = true;

    // 定期检查归集条件
    const checkInterval = setInterval(async () => {
      if (!this.isRunning) {
        clearInterval(checkInterval);
        return;
      }

      try {
        await this.checkCollectionTriggers();
      } catch (error) {
        console.log(colors.red(`❌ 归集检查失败: ${error.message}`));
      }
    }, 30000); // 30秒检查一次

    console.log(colors.green('✅ 自动归集监控已启动'));
    console.log(`   检查间隔: 30秒`);
    console.log(`   策略数量: ${this.collectionStrategies.length}\n`);
  }

  /**
   * 停止归集监控
   */
  stopAutoCollection() {
    this.isRunning = false;
    console.log(colors.yellow('⏹️  自动归集监控已停止'));
  }

  /**
   * 工具方法：等待
   */
  async sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// 命令行执行
if (require.main === module) {
  const simulator = new AutoCollectionSimulator();

  async function runSimulation() {
    try {
      // 从共享配置读取API密钥
      const fs = require('fs');
      let apiKey, apiSecret;
      try {
        const sharedConfig = JSON.parse(fs.readFileSync('../../shared-enterprise-config.json', 'utf8'));
        apiKey = sharedConfig.apiKey;
        apiSecret = sharedConfig.apiSecret;
        console.log(`🔑 使用共享配置中的API密钥: ${apiKey.substring(0, 8)}...`);
      } catch (error) {
        console.log('⚠️  无法读取共享配置，使用默认测试密钥');
        apiKey = 'test';
        apiSecret = 'test_secret';
      }
      
      // 读取RSA私钥并设置到模拟器
      const path = require('path');
      const keyPath = path.join(__dirname, '../../test-enterprise-private-key.pem');
      const privateKey = fs.readFileSync(keyPath, 'utf8');
      simulator.privateKey = privateKey;
      
      // 模拟企业认证
      simulator.initializeAuth(apiKey, apiSecret);

      // 配置测试归集策略
      const testStrategy = {
        enabled: true,
        targetAddress: '0x9b47DBEFa97CaAd35aa21294F1412B90f38c16C5',
        strategies: [
          {
            tokenId: '0x01',
            tokenSymbol: 'BNB',
            chainId: '97',
            threshold: '0.5',
            percentage: 90,
            enabled: true
          }
        ]
      };

      await simulator.configureCollectionStrategy(testStrategy);
      await simulator.startAutoCollection();

      // 优雅退出
      process.on('SIGINT', () => {
        console.log(colors.yellow('\n📊 归集统计:'));
        console.log(`   策略数量: ${simulator.collectionStrategies.length}`);
        console.log(`   运行状态: ${simulator.isRunning}`);
        simulator.stopAutoCollection();
        process.exit(0);
      });

      console.log(colors.blue('按 Ctrl+C 停止归集监控'));

    } catch (error) {
      console.log(colors.red(`❌ 归集模拟器启动失败: ${error.message}`));
      process.exit(1);
    }
  }

  runSimulation();
}

module.exports = { AutoCollectionSimulator };
