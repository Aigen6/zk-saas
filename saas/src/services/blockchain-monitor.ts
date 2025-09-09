/**
 * 区块链事件监听器服务
 * 监听NATS消息队列中的区块链事件，处理充值、归集、提现通知
 */
import { connect, NatsConnection, Subscription } from 'nats';
import { createLogger } from '../utils/logger';
import { WebhookService } from './webhook-service';
import { Enterprise, DepositRecord, UserWallet, PaymentOrder } from '../models';
import { EnterpriseContract } from '../models/contracts';
import { WEBHOOK_EVENTS } from '../types';
import { getTokenSymbol, normalizeToWei, formatWeiAmount, getTokenDecimals } from '../utils/token-utils';

const logger = createLogger('BlockchainMonitor');

export interface DepositEvent {
  eventType: 'deposit_detected';
  timestamp: string;
  chainId: string;
  txHash: string;
  blockNumber: number;
  deposit: {
    uid: string;
    userWalletAddress: string;
    tokenAddress: string;
    tokenSymbol: string;
    amount: string;
    amountFormatted: string;
    fromAddress: string;
    enterpriseId: string;
  };
}

// TODO: 归集和提现事件接口暂时移除，后续实现时添加

export class BlockchainMonitorService {
  private nats: NatsConnection | null = null;
  private subscriptions: Subscription[] = [];
  private webhookService: WebhookService;
  private isRunning = false;

  constructor() {
    this.webhookService = new WebhookService();
  }

  /**
   * 初始化NATS连接和事件监听
   */
  async initialize(): Promise<void> {
    try {
      // 连接到NATS服务器
      this.nats = await connect({ 
        servers: [process.env.NATS_URL || 'nats://localhost:4222'],
        name: 'saas-blockchain-monitor',
        reconnect: true,
        maxReconnectAttempts: -1,
        reconnectTimeWait: 2000,
      });

      logger.info('NATS连接成功');

      // 设置监听器
      await this.setupEventListeners();
      
      this.isRunning = true;
      logger.info('区块链监听器启动成功');

    } catch (error) {
      logger.error('NATS连接失败:', error);
      throw error;
    }
  }

  /**
   * 设置事件监听器
   */
  private async setupEventListeners(): Promise<void> {
    if (!this.nats) throw new Error('NATS连接未建立');

    // 监听代币Transfer事件 (ERC20充值检测)
    const tokenTransferSub = this.nats.subscribe('zkpay.bsc.*.Transfer');
    this.subscriptions.push(tokenTransferSub);
    this.processMessages(tokenTransferSub, this.handleTokenTransfer.bind(this));

    // 集中化事件监听 - 通过GlobalWalletFactory统一监听
    await this.setupCentralizedEventListeners();

    logger.info('事件监听器设置完成');
  }

  /**
   * 处理NATS消息
   */
  private async processMessages(subscription: Subscription, handler: (event: any) => Promise<void>): Promise<void> {
    try {
      for await (const msg of subscription) {
        try {
          const event = JSON.parse(msg.data.toString());
          await handler(event);
        } catch (error) {
          logger.error('处理消息失败:', error, { data: msg.data.toString() });
        }
      }
    } catch (error) {
      logger.error('消息处理循环异常:', error);
    }
  }

  /**
   * 设置集中化事件监听器 (通过GlobalWalletFactory)
   */
  private async setupCentralizedEventListeners(): Promise<void> {
    try {
      // 获取GlobalWalletFactory合约地址
      const factoryContract = await this.getGlobalWalletFactoryAddress();
      if (!factoryContract) {
        logger.warn('未找到GlobalWalletFactory合约地址');
        return;
      }

      const contractAddress = factoryContract.toLowerCase();

      // 监听钱包资金接收事件 (目前唯一已实现的集中化事件)
      const fundsReceivedSub = this.nats!.subscribe(`zkpay.bsc.${contractAddress}.WalletFundsReceived`);
      this.subscriptions.push(fundsReceivedSub);
      this.processMessages(fundsReceivedSub, this.handleCentralizedFundsReceived.bind(this));

      // TODO: 以下事件暂未在合约中实际触发，后续实现
      // - WalletFundsCollected (需要在EnterpriseCollector中调用Factory记录)
      // - WalletFundsWithdrawn (需要在提现流程中调用Factory记录)

      logger.info('集中化事件监听器设置完成:', {
        factoryContract: contractAddress,
        implementedEvents: ['WalletFundsReceived'],
        pendingEvents: ['WalletFundsCollected', 'WalletFundsWithdrawn']
      });
    } catch (error) {
      logger.error('设置集中化事件监听器失败:', error);
    }
  }

  /**
   * 获取GlobalWalletFactory合约地址
   */
  private async getGlobalWalletFactoryAddress(): Promise<string | null> {
    try {
      const { GlobalContract } = await import('../models/contracts');
      const factoryContract = await GlobalContract.findOne({
        where: {
          chainId: '97',
          contractType: 'wallet_factory',
          status: 'active'
        }
      });
      return factoryContract?.contractAddress || null;
    } catch (error) {
      logger.error('获取GlobalWalletFactory地址失败:', error);
      return null;
    }
  }

  /**
   * 处理集中化资金接收事件
   */
  private async handleCentralizedFundsReceived(event: any): Promise<void> {
    logger.info('收到集中化资金接收事件:', {
      enterpriseContract: event.enterpriseContract,
      wallet: event.wallet,
      token: event.token,
      amount: event.amount,
      from: event.from
    });

    try {
      // 查找用户钱包信息
      const userWallet = await UserWallet.findOne({
        where: {
          address: event.wallet?.toLowerCase(),
          chainId: '97'
        }
      });

      if (!userWallet) {
        logger.warn('用户钱包未找到:', { address: event.wallet });
        return;
      }

      // 转换为标准的充值事件格式
      const depositEvent: DepositEvent = {
        eventType: 'deposit_detected' as const,
        timestamp: new Date().toISOString(),
        chainId: '97',
        txHash: event.txHash || event.transactionHash || 'unknown',
        blockNumber: event.blockNumber || 0,
        deposit: {
          uid: userWallet.uid,
          userWalletAddress: event.wallet,
          tokenAddress: event.token,
          tokenSymbol: getTokenSymbol(event.token, '97'),
          amount: normalizeToWei(event.amount, event.token, '97'), // 统一转换为wei值
          amountFormatted: formatWeiAmount(normalizeToWei(event.amount, event.token, '97')),
          fromAddress: event.from,
          enterpriseId: userWallet.enterpriseId
        }
      };

      await this.handleDepositDetected(depositEvent);
    } catch (error) {
      logger.error('处理集中化资金接收事件失败:', error);
    }
  }

  // TODO: 以下事件处理函数将在合约实现相应事件触发后添加
  // - handleCentralizedFundsCollected (归集事件)
  // - handleCentralizedFundsWithdrawn (提现事件)

  /**
   * 设置企业合约事件监听器 (已弃用，使用集中化方案)
   * 
   * 新方案：通过GlobalWalletFactory统一记录所有事件
   * - 优势：无需为每个企业单独配置blockscanner
   * - 简化：固定监听GlobalWalletFactory的3个事件即可
   * - 扩展：新企业自动纳入监听范围
   */
  private async setupEnterpriseContractListeners(): Promise<void> {
    logger.info('企业合约事件监听已迁移到集中化方案 (GlobalWalletFactory)');
  }

  /**
   * 处理代币Transfer事件 (ERC20充值检测)
   */
  private async handleTokenTransfer(event: any): Promise<void> {
    logger.info('收到代币Transfer事件:', {
      from: event.from,
      to: event.to,
      value: event.value,
      txHash: event.txHash || 'unknown'
    });

    try {
      // 检查to地址是否是我们管理的用户钱包
      const userWallet = await UserWallet.findOne({
        where: {
          address: event.to?.toLowerCase(),
          chainId: '97' // BSC测试网
        }
      });

      if (!userWallet) {
        // 不是我们管理的地址，忽略
        return;
      }

      // 转换为标准的充值事件格式进行处理
      const depositEvent: DepositEvent = {
        eventType: 'deposit_detected' as const,
        timestamp: new Date().toISOString(),
        chainId: '97',
        txHash: event.txHash || event.transactionHash,
        blockNumber: event.blockNumber || 0,
        deposit: {
          uid: userWallet.uid,
          userWalletAddress: event.to?.toLowerCase(),
          tokenAddress: event.address || event.contractAddress, // ERC20合约地址
          tokenSymbol: getTokenSymbol(event.address || event.contractAddress, '97'),
          amount: normalizeToWei(event.value, event.address || event.contractAddress, '97'), // 统一转换为wei值
          amountFormatted: formatWeiAmount(normalizeToWei(event.value, event.address || event.contractAddress, '97')),
          fromAddress: event.from,
          enterpriseId: userWallet.enterpriseId
        }
      };

      await this.handleDepositDetected(depositEvent);

    } catch (error) {
      logger.error('处理代币Transfer事件失败:', error);
    }
  }

  /**
   * 处理企业合约归集事件 (BatchCollectionExecuted)
   */
  private async handleEnterpriseCollectionEvent(event: any, enterpriseId: string): Promise<void> {
    logger.info('收到企业批量归集事件:', {
      enterpriseId,
      wallets: event.wallets,
      tokens: event.tokens,
      amounts: event.amounts,
      totalAmount: event.totalAmount,
      executor: event.executor
    });

    // TODO: 归集事件处理逻辑暂时跳过
    // 可以在这里更新归集记录状态，发送Webhook通知
  }

  /**
   * 处理资金收集事件 (FundsCollected)
   */
  private async handleFundsCollectedEvent(event: any, enterpriseId: string): Promise<void> {
    logger.info('收到资金收集事件:', {
      enterpriseId,
      wallet: event.wallet,
      token: event.token,
      amount: event.amount,
      collector: event.collector,
      timestamp: event.timestamp
    });

    // TODO: 单笔资金收集事件处理逻辑暂时跳过
  }

  /**
   * 处理企业合约提现事件 (FundsWithdrawn)
   */
  private async handleEnterpriseWithdrawalEvent(event: any, enterpriseId: string): Promise<void> {
    logger.info('收到企业提现事件:', {
      enterpriseId,
      token: event.token,
      to: event.to,
      amount: event.amount,
      operator: event.operator
    });

    // TODO: 提现事件处理逻辑暂时跳过
    // 可以在这里更新提现记录状态，发送Webhook通知
  }

  /**
   * 处理用户钱包事件
   */
  private async handleUserWalletEvent(event: any): Promise<void> {
    logger.info('收到用户钱包事件:', {
      token: event.token,
      amount: event.amount,
      collector: event.collector
    });

    // TODO: 用户钱包事件处理逻辑暂时跳过
  }

  /**
   * 处理Treasury充值事件
   */
  private async handleTreasuryDeposit(event: any): Promise<void> {
    logger.info('收到Treasury充值事件:', event);
    // TODO: Treasury事件处理逻辑暂时跳过
  }

  /**
   * 处理归集事件
   */
  private async handleCollectionEvent(event: any): Promise<void> {
    logger.info('收到归集事件:', event);
    // TODO: 归集事件处理逻辑暂时跳过
  }

  /**
   * 处理提现事件
   */
  private async handleWithdrawalEvent(event: any): Promise<void> {
    logger.info('收到提现事件:', event);
    // TODO: 提现事件处理逻辑暂时跳过
  }

  // 代币相关函数已迁移到 utils/token-utils.ts 统一管理

  /**
   * 处理充值检测事件
   */
  private async handleDepositDetected(event: DepositEvent): Promise<void> {
    logger.info('收到充值事件:', {
      uid: event.deposit.uid,
      amount: event.deposit.amountFormatted,
      token: event.deposit.tokenSymbol,
      txHash: event.txHash
    });

    try {
      // 1. 优先查找对应的支付订单
      const paymentOrder = await PaymentOrder.findOne({
        where: { 
          uid: event.deposit.uid,
          enterpriseId: event.deposit.enterpriseId,
          status: 'pending' // 只处理待支付的订单
        },
        order: [['createdAt', 'DESC']] // 最新的订单优先
      });

      let depositType = 'deposit'; // 默认为普通充值
      let relatedOrderId = null;

      if (paymentOrder) {
        // 找到对应的支付订单
        depositType = 'order_payment';
        relatedOrderId = paymentOrder.id;
        
        // 更新订单状态为已支付
        await PaymentOrder.update(
          { 
            status: 'paid',
            paidAt: new Date(),
            paidAmount: event.deposit.amount,
            paidChainId: event.chainId,
            paidTxHash: event.txHash
          },
          { where: { id: paymentOrder.id } }
        );

        logger.info('支付订单已更新:', { 
          orderId: paymentOrder.id,
          orderNo: paymentOrder.orderId,
          amount: event.deposit.amount
        });
      }

      // 2. 查找用户钱包记录
      const userWallet = await UserWallet.findOne({
        where: {
          address: event.deposit.userWalletAddress?.toLowerCase(),
          enterpriseId: event.deposit.enterpriseId,
          chainId: event.chainId
        },
        include: [{ model: Enterprise, as: 'enterprise' }]
      });

      if (!userWallet) {
        logger.error('用户钱包未找到:', { address: event.deposit.userWalletAddress });
        return;
      }

      // 3. 创建或更新充值记录
      const [depositRecord, created] = await DepositRecord.findOrCreate({
        where: { txHash: event.txHash },
        defaults: {
          uid: event.deposit.uid,
          enterpriseId: event.deposit.enterpriseId,
          walletId: userWallet.id,
          tokenId: this.mapTokenAddressToId(event.deposit.tokenAddress, event.chainId),
          tokenSymbol: event.deposit.tokenSymbol,
          chainId: event.chainId,
          fromAddress: event.deposit.fromAddress,
          toAddress: event.deposit.userWalletAddress,
          amount: event.deposit.amount,
          txHash: event.txHash,
          blockHeight: event.blockNumber,
          confirmations: 12, // 假设已确认
          status: 'confirmed',
          webhookSent: false,
          webhookRetryCount: 0,
          confirmedAt: new Date()
          // TODO: 关联订单ID和充值类型字段需要在数据库中添加
        }
      });

      if (created) {
        logger.info('充值记录已创建:', { 
          depositId: depositRecord.id,
          depositType,
          relatedOrderId 
        });
      } else {
        logger.info('充值记录已存在:', { depositId: depositRecord.id });
      }

      // 4. 发送Webhook通知
      const enterprise = await Enterprise.findByPk(event.deposit.enterpriseId);
      if (enterprise && enterprise.webhookUrl) {
        // 根据充值类型决定发送哪种事件通知
        const eventType = depositType === 'order_payment' ? WEBHOOK_EVENTS.ORDER_PAYMENT : WEBHOOK_EVENTS.DEPOSIT;
        
        if (enterprise.webhookEvents.includes(eventType)) {
          if (depositType === 'order_payment' && paymentOrder) {
            await this.webhookService.sendOrderPaymentNotification(enterprise, depositRecord, paymentOrder);
          } else {
            await this.webhookService.sendDepositNotification(enterprise, depositRecord);
          }
        }
      }

    } catch (error) {
      logger.error('处理充值事件失败:', error);
    }
  }

  // TODO: 归集和提现事件处理逻辑暂时跳过，后续实现

  /**
   * 将代币地址映射到TokenId
   */
  private mapTokenAddressToId(tokenAddress: string, chainId: string): string {
    // 根据链和代币地址映射到标准TokenId
    const tokenMappings: Record<string, Record<string, string>> = {
      '97': { // BSC测试网
        '0x337610d27c682E347C9cD60BD4b3b107C9d34dDd': '0x01', // USDT
        '0x64544969ed7EBf5f083679233325356EbE738930': '0x02', // USDC
        '0x0000000000000000000000000000000000000000': '0x01', // BNB (原生代币，映射为USDT ID)
      },
      '714': { // BSC主网
        '0x55d398326f99059fF775485246999027B3197955': '0x01', // USDT
        '0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d': '0x02', // USDC
        '0x0000000000000000000000000000000000000000': '0x01', // BNB
      }
    };

    return tokenMappings[chainId]?.[tokenAddress] || '0x01';
  }

  /**
   * 停止监听服务
   */
  async shutdown(): Promise<void> {
    this.isRunning = false;
    
    // 取消所有订阅
    for (const sub of this.subscriptions) {
      try {
        await sub.unsubscribe();
      } catch (error) {
        logger.error('取消订阅失败:', error);
      }
    }
    this.subscriptions = [];

    // 关闭NATS连接
    if (this.nats) {
      try {
        await this.nats.close();
        this.nats = null;
        logger.info('NATS连接已关闭');
      } catch (error) {
        logger.error('关闭NATS连接失败:', error);
      }
    }
  }

  /**
   * 健康检查
   */
  getHealthStatus(): { status: string; details: any } {
    return {
      status: this.isRunning && this.nats?.isClosed() === false ? 'healthy' : 'unhealthy',
      details: {
        isRunning: this.isRunning,
        natsConnected: this.nats?.isClosed() === false,
        subscriptionsCount: this.subscriptions.length,
        lastCheck: new Date().toISOString()
      }
    };
  }
}
