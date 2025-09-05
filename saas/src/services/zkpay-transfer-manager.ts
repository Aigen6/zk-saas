/**
 * ZKPay转账管理器
 * 负责使用ZKPay SDK执行隐私转账
 */

import { logger } from '../utils/logger';
import { EnterpriseTransferConfig } from './enterprise-config-manager';

// 引入ZKPay SDK（从子模块导入）
// import { ZKPayClient } from '../../zksdk/core/zkpay-client-library';

export interface TransferRequest {
  enterpriseId: string;
  tokenSymbol: string;
  amount: string;
  recipientAddress: string;
  chainId: number;
  priority: number;
  metadata?: any;
}

export interface TransferResult {
  enterpriseId: string;
  transfersExecuted: number;
  totalAmountTransferred: string;
  transactions: ZKPayTransaction[];
  errors: string[];
  timestamp: Date;
}

export interface ZKPayTransaction {
  transferId: string;
  tokenSymbol: string;
  amount: string;
  amountFormatted: string;
  recipientAddress: string;
  chainId: number;
  commitmentHash?: string;
  transactionHash?: string;
  status: 'pending' | 'committed' | 'completed' | 'failed';
  zkProofGenerated: boolean;
  gasUsed?: string;
  createdAt: Date;
  completedAt?: Date;
}

export interface ZKPayConfig {
  apiEndpoint: string;
  privateKey: string;
  retryAttempts: number;
  retryDelay: number;
  timeoutMs: number;
}

export class ZKPayTransferManager {
  private zkPayClients: Map<string, any> = new Map(); // ZKPayClient instances
  private pendingTransfers: Map<string, TransferRequest[]> = new Map();
  private activeTransactions: Map<string, ZKPayTransaction> = new Map();

  constructor() {
    logger.info('🔐 ZKPay转账管理器初始化完成');
  }

  /**
   * 执行企业转账
   */
  public async executeEnterpriseTransfer(
    enterpriseId: string,
    config: EnterpriseTransferConfig
  ): Promise<TransferResult> {
    logger.info(`💸 开始执行企业 ${enterpriseId} 的ZKPay转账`);

    const result: TransferResult = {
      enterpriseId,
      transfersExecuted: 0,
      totalAmountTransferred: '0',
      transactions: [],
      errors: [],
      timestamp: new Date()
    };

    try {
      if (!config.zkPayEnabled || !config.zkPayConfig) {
        logger.info(`⏭️ 企业 ${enterpriseId} 未启用ZKPay转账，跳过`);
        return result;
      }

      // 1. 初始化或获取ZKPay客户端
      const zkPayClient = await this.getOrCreateZKPayClient(enterpriseId, config.zkPayConfig);

      // 2. 获取企业待转账资产
      const transferRequests = await this.getEnterpriseTransferRequests(enterpriseId, config);
      
      if (transferRequests.length === 0) {
        logger.info(`📊 企业 ${enterpriseId} 暂无需要转账的资产`);
        return result;
      }

      logger.info(`📊 企业 ${enterpriseId} 需要转账 ${transferRequests.length} 笔资产`);

      // 3. 按优先级排序转账请求
      const sortedRequests = this.sortTransferRequests(transferRequests, config.transferPriority);

      // 4. 执行转账操作
      for (const request of sortedRequests) {
        try {
          const transaction = await this.executeZKPayTransfer(zkPayClient, request, config);
          if (transaction) {
            result.transactions.push(transaction);
            result.transfersExecuted++;
            
            // 累加转账金额（转换为统一单位）
            const transferAmount = parseFloat(request.amount);
            const currentTotal = parseFloat(result.totalAmountTransferred || '0');
            result.totalAmountTransferred = (currentTotal + transferAmount).toString();
          }
        } catch (error) {
          const errorMsg = `ZKPay转账失败 ${request.tokenSymbol} ${request.amount} to ${request.recipientAddress}: ${error instanceof Error ? error.message : String(error)}`;
          logger.error(errorMsg);
          result.errors.push(errorMsg);
        }
      }

      logger.info(`✅ 企业 ${enterpriseId} ZKPay转账完成 - 执行了 ${result.transfersExecuted} 笔转账`);

    } catch (error) {
      const errorMsg = `企业ZKPay转账失败: ${error instanceof Error ? error.message : String(error)}`;
      logger.error(errorMsg);
      result.errors.push(errorMsg);
    }

    return result;
  }

  /**
   * 获取或创建ZKPay客户端
   */
  private async getOrCreateZKPayClient(enterpriseId: string, config: ZKPayConfig): Promise<any> {
    // 先从缓存获取
    let client = this.zkPayClients.get(enterpriseId);
    
    if (!client) {
      try {
        logger.info(`🔐 为企业 ${enterpriseId} 创建ZKPay客户端`);
        
        // TODO: 实际创建ZKPay客户端
        // 这里需要使用zksdk子模块中的ZKPayClient
        /*
        const zkPayConfig = {
          apiUrl: config.apiEndpoint,
          timeout: config.timeoutMs || 30000,
          retryAttempts: config.retryAttempts || 3,
          retryDelay: config.retryDelay || 5000
        };

        client = new ZKPayClient(zkPayConfig);
        await client.initialize();
        await client.login(config.privateKey);
        */
        
        // 临时模拟客户端
        client = {
          deposit: async (chainId: number, tokenSymbol: string, amount: string) => {
            logger.info(`💰 模拟存款: ${amount} ${tokenSymbol} on chain ${chainId}`);
            return { success: true, depositId: `deposit_${Date.now()}` };
          },
          executeCommitmentSync: async (checkbookId: string, allocations: any[]) => {
            logger.info(`🔗 模拟执行Commitment: ${checkbookId}`);
            return { 
              success: true, 
              commitmentHash: `0x${Math.random().toString(16).substring(2, 66)}`,
              status: 'with_checkbook' 
            };
          },
          generateProofSync: async (checkbookId: string, recipientInfo: any) => {
            logger.info(`🧮 模拟生成提现证明: ${checkbookId}`);
            return { 
              success: true, 
              transactionHash: `0x${Math.random().toString(16).substring(2, 66)}`,
              status: 'completed' 
            };
          },
          getUserDeposits: async () => {
            return [];
          }
        };
        
        // 缓存客户端
        this.zkPayClients.set(enterpriseId, client);
        
        logger.info(`✅ 企业 ${enterpriseId} ZKPay客户端创建成功`);
      } catch (error) {
        logger.error(`❌ 创建ZKPay客户端失败:`, error);
        throw new Error(`Failed to create ZKPay client: ${error instanceof Error ? error.message : String(error)}`);
      }
    }

    return client;
  }

  /**
   * 获取企业转账请求
   */
  private async getEnterpriseTransferRequests(
    enterpriseId: string, 
    config: EnterpriseTransferConfig
  ): Promise<TransferRequest[]> {
    try {
      logger.info(`🔍 获取企业 ${enterpriseId} 的转账请求`);
      
      // TODO: 从数据库或企业合约查询待转账资产
      // 1. 查询企业合约中的资产余额
      // 2. 根据transferThreshold过滤需要转账的资产
      // 3. 创建转账请求
      
      /*
      const query = `
        SELECT 
          ea.token_symbol,
          ea.balance,
          ea.chain_id,
          ea.contract_address
        FROM enterprise_assets ea
        WHERE ea.enterprise_id = $1 
          AND ea.balance > 0
          AND ea.status = 'available'
        ORDER BY ea.updated_at DESC
      `;
      
      const assets = await this.databaseService.query(query, [enterpriseId]);
      const requests: TransferRequest[] = [];
      
      for (const asset of assets) {
        const threshold = config.transferThreshold[asset.token_symbol];
        if (threshold && parseFloat(asset.balance) >= parseFloat(threshold)) {
          requests.push({
            enterpriseId,
            tokenSymbol: asset.token_symbol,
            amount: asset.balance,
            recipientAddress: config.recipientAddress,
            chainId: asset.chain_id,
            priority: this.calculateTransferPriority(asset, config),
            metadata: {
              contractAddress: asset.contract_address,
              threshold: threshold
            }
          });
        }
      }
      
      return requests;
      */
      
      // 临时返回空数组
      return [];
    } catch (error) {
      logger.error(`获取转账请求失败:`, error);
      return [];
    }
  }

  /**
   * 排序转账请求
   */
  private sortTransferRequests(
    requests: TransferRequest[], 
    priority: string
  ): TransferRequest[] {
    switch (priority) {
      case 'amount_desc':
        return requests.sort((a, b) => parseFloat(b.amount) - parseFloat(a.amount));
      
      case 'amount_asc':
        return requests.sort((a, b) => parseFloat(a.amount) - parseFloat(b.amount));
      
      case 'time_asc':
        // 按创建时间排序（这里简化为按数组顺序）
        return requests;
      
      default:
        return requests;
    }
  }

  /**
   * 执行单笔ZKPay转账
   */
  private async executeZKPayTransfer(
    zkPayClient: any,
    request: TransferRequest,
    config: EnterpriseTransferConfig
  ): Promise<ZKPayTransaction | null> {
    const transferId = `transfer_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    
    logger.info(`💸 开始执行ZKPay转账: ${transferId}`);
    logger.info(`📊 转账详情: ${request.amount} ${request.tokenSymbol} -> ${request.recipientAddress}`);

    const transaction: ZKPayTransaction = {
      transferId,
      tokenSymbol: request.tokenSymbol,
      amount: request.amount,
      amountFormatted: `${request.amount} ${request.tokenSymbol}`,
      recipientAddress: request.recipientAddress,
      chainId: request.chainId,
      status: 'pending',
      zkProofGenerated: false,
      createdAt: new Date()
    };

    // 记录活跃交易
    this.activeTransactions.set(transferId, transaction);

    try {
      // 1. 执行存款（如果需要）
      logger.info(`💰 步骤1: 执行存款 ${request.amount} ${request.tokenSymbol}`);
      const depositResult = await zkPayClient.deposit(
        request.chainId, 
        request.tokenSymbol, 
        request.amount
      );
      
      if (!depositResult.success) {
        throw new Error(`存款失败: ${depositResult.error || 'Unknown error'}`);
      }

      // 2. 等待存款确认并获取checkbook
      logger.info(`⏳ 步骤2: 等待存款确认...`);
      await this.waitForDeposit(zkPayClient, depositResult.depositId);
      
      const deposits = await zkPayClient.getUserDeposits();
      const targetDeposit = deposits.find((d: any) => d.id === depositResult.depositId);
      
      if (!targetDeposit) {
        throw new Error('未找到目标存款记录');
      }

      // 3. 执行Commitment
      logger.info(`🔗 步骤3: 执行Commitment`);
      const allocations = [{
        recipient_address: request.recipientAddress,
        amount: request.amount,
        recipient_chain_id: request.chainId
      }];

      const commitmentResult = await zkPayClient.executeCommitmentSync(
        targetDeposit.checkbookId,
        allocations
      );

      if (!commitmentResult.success) {
        throw new Error(`Commitment执行失败: ${commitmentResult.error || 'Unknown error'}`);
      }

      transaction.commitmentHash = commitmentResult.commitmentHash;
      transaction.status = 'committed';
      transaction.zkProofGenerated = true;

      // 4. 生成提现证明
      logger.info(`🧮 步骤4: 生成提现证明`);
      const proofResult = await zkPayClient.generateProofSync(
        targetDeposit.checkbookId,
        {
          recipientAddress: request.recipientAddress,
          amount: request.amount,
          chainId: request.chainId
        }
      );

      if (!proofResult.success) {
        throw new Error(`提现证明生成失败: ${proofResult.error || 'Unknown error'}`);
      }

      transaction.transactionHash = proofResult.transactionHash;
      transaction.status = 'completed';
      transaction.completedAt = new Date();
      transaction.gasUsed = proofResult.gasUsed;

      logger.info(`✅ ZKPay转账完成: ${transferId}`);
      logger.info(`🔗 Commitment哈希: ${transaction.commitmentHash}`);
      logger.info(`🔗 交易哈希: ${transaction.transactionHash}`);

      return transaction;

    } catch (error) {
      logger.error(`❌ ZKPay转账失败: ${transferId}`, error);
      
      transaction.status = 'failed';
      transaction.completedAt = new Date();

      // 根据配置进行重试
      if (config.zkPayConfig && config.zkPayConfig.retryAttempts > 0) {
        await this.scheduleTransferRetry(request, config, transferId);
      }

      throw error;

    } finally {
      // 清理活跃交易记录
      this.activeTransactions.delete(transferId);
    }
  }

  /**
   * 等待存款确认
   */
  private async waitForDeposit(zkPayClient: any, depositId: string, maxWaitTime: number = 300): Promise<void> {
    const startTime = Date.now();
    const checkInterval = 5000; // 5秒检查一次

    while (Date.now() - startTime < maxWaitTime * 1000) {
      try {
        const deposits = await zkPayClient.getUserDeposits();
        const deposit = deposits.find((d: any) => d.id === depositId);
        
        if (deposit && deposit.status === 'ready_for_commitment') {
          logger.info(`✅ 存款 ${depositId} 已确认`);
          return;
        }

        logger.info(`⏳ 等待存款确认: ${depositId}, 状态: ${deposit?.status || 'unknown'}`);
        await new Promise(resolve => setTimeout(resolve, checkInterval));
      } catch (error) {
        logger.error(`检查存款状态失败:`, error);
        await new Promise(resolve => setTimeout(resolve, checkInterval));
      }
    }

    throw new Error(`等待存款确认超时: ${depositId}`);
  }

  /**
   * 调度转账重试
   */
  private async scheduleTransferRetry(
    request: TransferRequest,
    config: EnterpriseTransferConfig,
    originalTransferId: string
  ): Promise<void> {
    if (!config.zkPayConfig || config.zkPayConfig.retryAttempts <= 0) {
      return;
    }

    logger.info(`🔄 调度转账重试: ${originalTransferId}, 延迟: ${config.zkPayConfig.retryDelay}ms`);

    setTimeout(async () => {
      try {
        const zkPayClient = await this.getOrCreateZKPayClient(request.enterpriseId, config.zkPayConfig!);
        await this.executeZKPayTransfer(zkPayClient, request, {
          ...config,
          zkPayConfig: {
            ...config.zkPayConfig!,
            retryAttempts: config.zkPayConfig!.retryAttempts - 1
          }
        });
      } catch (error) {
        logger.error(`❌ 转账重试失败: ${originalTransferId}`, error);
      }
    }, config.zkPayConfig.retryDelay || 5000);
  }

  /**
   * 计算转账优先级
   */
  private calculateTransferPriority(asset: any, config: EnterpriseTransferConfig): number {
    // 基于金额、代币类型等计算优先级
    const amount = parseFloat(asset.balance);
    const baseScore = Math.min(amount / 1000, 10); // 基础分数，最高10分
    
    // 主流代币优先级更高
    const tokenPriority = ['USDT', 'USDC', 'ETH', 'BNB'].indexOf(asset.token_symbol);
    const tokenScore = tokenPriority >= 0 ? (4 - tokenPriority) : 0;
    
    return baseScore + tokenScore;
  }

  /**
   * 获取活跃交易状态
   */
  public getActiveTransactions(): ZKPayTransaction[] {
    return Array.from(this.activeTransactions.values());
  }

  /**
   * 获取转账统计信息
   */
  public getTransferStats(): {
    activeTransactions: number;
    connectedClients: number;
    totalTransfersToday: number;
  } {
    return {
      activeTransactions: this.activeTransactions.size,
      connectedClients: this.zkPayClients.size,
      totalTransfersToday: 0 // TODO: 从数据库统计
    };
  }

  /**
   * 清理客户端连接
   */
  public async cleanup(): Promise<void> {
    logger.info('🧹 清理ZKPay客户端连接...');
    
    // 清理所有客户端
    for (const [enterpriseId, client] of this.zkPayClients) {
      try {
        // TODO: 如果客户端有cleanup方法，调用它
        // await client.cleanup();
        logger.info(`✅ 已清理企业 ${enterpriseId} 的ZKPay客户端`);
      } catch (error) {
        logger.error(`清理客户端失败 ${enterpriseId}:`, error);
      }
    }
    
    this.zkPayClients.clear();
    this.activeTransactions.clear();
    this.pendingTransfers.clear();
    
    logger.info('✅ ZKPay转账管理器清理完成');
  }
}
