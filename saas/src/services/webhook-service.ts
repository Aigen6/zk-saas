/**
 * Webhook通知服务
 * 根据企业配置发送各种事件通知
 */
import axios, { AxiosResponse } from 'axios';
import { createLogger } from '../utils/logger';
import { Enterprise, DepositRecord, PaymentOrder } from '../models';
import { Op } from 'sequelize';
import { WEBHOOK_EVENTS } from '../types';

const logger = createLogger('WebhookService');

export interface WebhookPayload {
  eventType: string;
  timestamp: string;
  data: any;
  signature?: string;
}

export class WebhookService {
  private readonly timeout: number = 30000; // 30秒超时
  private readonly maxRetries: number = 3;

  /**
   * 发送充值通知
   */
  async sendDepositNotification(enterprise: Enterprise, depositRecord: DepositRecord): Promise<boolean> {
    if (!enterprise.webhookUrl || !enterprise.webhookEvents.includes(WEBHOOK_EVENTS.DEPOSIT)) {
      logger.debug('企业未配置充值Webhook:', { enterpriseId: enterprise.id });
      return true; // 未配置不算失败
    }

    const payload: WebhookPayload = {
      eventType: WEBHOOK_EVENTS.DEPOSIT,
      timestamp: new Date().toISOString(),
      data: {
        // 用户和交易信息
        uid: depositRecord.uid,                      // 用户ID
        txHash: depositRecord.txHash,                // 区块链交易哈希
        
        // 资金信息
        tokenSymbol: depositRecord.tokenSymbol,
        chainId: depositRecord.chainId,
        amount: depositRecord.amount,                    // wei值 (统一18位小数)
        
        // 地址信息
        fromAddress: depositRecord.fromAddress,      // 付款方地址
        userWalletAddress: depositRecord.toAddress,  // 用户钱包地址
        
        // 确认信息
        confirmations: depositRecord.confirmations,
        confirmedAt: depositRecord.confirmedAt
      }
    };

    return await this.sendWebhook(enterprise, payload, depositRecord.id, 'deposit');
  }

  /**
   * 发送订单支付通知
   */
  async sendOrderPaymentNotification(enterprise: Enterprise, depositRecord: DepositRecord, paymentOrder: PaymentOrder): Promise<boolean> {
    if (!enterprise.webhookUrl || !enterprise.webhookEvents.includes(WEBHOOK_EVENTS.ORDER_PAYMENT)) {
      logger.debug('企业未配置订单支付Webhook:', { enterpriseId: enterprise.id });
      return true; // 未配置不算失败
    }

    const payload: WebhookPayload = {
      eventType: WEBHOOK_EVENTS.ORDER_PAYMENT,
      timestamp: new Date().toISOString(),
      data: {
        // 订单信息
        orderNo: paymentOrder.orderId,               // 企业自定义订单号
        orderDetails: paymentOrder.orderDetails,    // 订单详情
        expectedAmount: paymentOrder.requestAmount,  // 订单要求金额 (wei值)
        actualAmount: depositRecord.amount,          // 实际支付金额 (wei值)
        paidAt: paymentOrder.paidAt,
        
        // 用户和交易信息
        uid: depositRecord.uid,                      // 用户ID
        txHash: depositRecord.txHash,                // 区块链交易哈希
        
        // 资金信息
        tokenSymbol: depositRecord.tokenSymbol,
        chainId: depositRecord.chainId,
        fromAddress: depositRecord.fromAddress,      // 付款方地址
        userWalletAddress: depositRecord.toAddress,  // 用户钱包地址
        
        // 确认信息
        confirmations: depositRecord.confirmations,
        confirmedAt: depositRecord.confirmedAt
      }
    };

    return await this.sendWebhook(enterprise, payload, depositRecord.id, 'order_payment');
  }

  /**
   * 发送Webhook请求
   */
  private async sendWebhook(
    enterprise: Enterprise, 
    payload: WebhookPayload, 
    recordId: string,
    eventType: string
  ): Promise<boolean> {
    const startTime = Date.now();
    
    try {
      logger.info('发送Webhook通知:', {
        enterpriseId: enterprise.id,
        webhookUrl: enterprise.webhookUrl,
        eventType: payload.eventType,
        recordId
      });

      const response: AxiosResponse = await axios.post(enterprise.webhookUrl!, payload, {
        timeout: this.timeout,
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'ZKPay-SaaS-Webhook/1.0',
          'X-ZKPay-Event': payload.eventType,
          'X-ZKPay-Timestamp': payload.timestamp,
          'X-ZKPay-Enterprise': enterprise.id
        },
        validateStatus: (status) => status >= 200 && status < 300
      });

      const duration = Date.now() - startTime;
      
      logger.info('Webhook发送成功:', {
        enterpriseId: enterprise.id,
        eventType: payload.eventType,
        responseStatus: response.status,
        responseTime: `${duration}ms`,
        recordId
      });

      // 更新发送状态
      await this.updateWebhookStatus(eventType, recordId, true, 0);
      
      return true;

    } catch (error: any) {
      const duration = Date.now() - startTime;
      
      logger.error('Webhook发送失败:', {
        enterpriseId: enterprise.id,
        eventType: payload.eventType,
        error: error.message,
        responseTime: `${duration}ms`,
        recordId
      });

      // 更新重试计数
      await this.updateWebhookStatus(eventType, recordId, false, 1);
      
      return false;
    }
  }

  /**
   * 更新Webhook发送状态
   */
  private async updateWebhookStatus(
    eventType: string, 
    recordId: string, 
    sent: boolean, 
    retryIncrement: number
  ): Promise<void> {
    try {
      if (eventType === 'deposit') {
        if (sent) {
          await DepositRecord.update(
            { 
              webhookSent: true,
              webhookRetryCount: 0
            },
            { where: { id: recordId } }
          );
        } else {
          await DepositRecord.increment('webhookRetryCount', {
            by: retryIncrement,
            where: { id: recordId }
          });
        }
      }
      // 其他事件类型的状态更新逻辑暂时跳过
    } catch (error) {
      logger.error('更新Webhook状态失败:', { eventType, recordId, error });
    }
  }

  /**
   * 格式化金额显示
   */
  private formatAmount(amount: string, tokenSymbol: string): string {
    try {
      const decimals = this.getTokenDecimals(tokenSymbol);
      const bigAmount = BigInt(amount);
      const divisor = BigInt(10 ** decimals);
      const integerPart = bigAmount / divisor;
      const fractionalPart = bigAmount % divisor;
      
      if (fractionalPart === 0n) {
        return integerPart.toString();
      }
      
      const fractionalStr = fractionalPart.toString().padStart(decimals, '0');
      const trimmedFractional = fractionalStr.replace(/0+$/, '');
      
      return trimmedFractional ? `${integerPart}.${trimmedFractional}` : integerPart.toString();
    } catch (error) {
      logger.error('金额格式化失败:', { amount, tokenSymbol, error });
      return amount;
    }
  }

  /**
   * 获取代币小数位数
   */
  private getTokenDecimals(tokenSymbol: string): number {
    const decimalsMap: Record<string, number> = {
      'USDT': 18,
      'USDC': 18, 
      'BNB': 18,
      'ETH': 18,
      'TRX': 6
    };
    
    return decimalsMap[tokenSymbol] || 18;
  }

  /**
   * 重试失败的Webhook通知
   */
  async retryFailedWebhooks(): Promise<void> {
    try {
      // 查找需要重试的充值记录
      const failedDeposits = await DepositRecord.findAll({
        where: {
          webhookSent: false,
          webhookRetryCount: { [Op.lt]: this.maxRetries }
        },
        include: [{ model: Enterprise, as: 'enterprise' }],
        limit: 50 // 批量处理50条
      });

      for (const deposit of failedDeposits) {
        const enterprise = await Enterprise.findByPk(deposit.enterpriseId);
        if (enterprise) {
          await this.sendDepositNotification(enterprise, deposit);
        }
      }

      if (failedDeposits.length > 0) {
        logger.info('重试Webhook完成:', { count: failedDeposits.length });
      }

    } catch (error) {
      logger.error('重试Webhook失败:', error);
    }
  }
}
