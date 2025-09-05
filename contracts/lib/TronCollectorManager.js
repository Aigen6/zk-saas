// TRON收集器管理类 - 专注于能量租用的可靠收集
const TronWeb = require('tronweb');
const EventEmitter = require('events');
const path = require('path');

// 导入现有的TRON能量管理器
const TronEnergyManager = require('../../e2e-automation/tron-energy-manager');

class TronCollectorManager extends EventEmitter {
    constructor(config) {
        super();
        this.config = config;
        this.tronWeb = null;
        this.contracts = {};
        this.userWallets = new Map();
        this.isMonitoring = false;
        this.energyManager = null;
        
        // 收集器配置
        this.collectorConfig = {
            minCollectionAmount: 1000000,      // 1 USDT
            batchSizeLimit: 50,                // 批量限制
            collectionThreshold: 10000000,     // 10 USDT收集阈值
            autoCollectionInterval: 3600000,   // 1小时自动收集
            maxRetries: 3,                     // 最大重试次数
            retryDelay: 5000                   // 重试延迟
        };
        
        // 网络配置
        this.networkConfig = {
            mainnet: {
                rpc: 'https://api.trongrid.io',
                usdt: 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t'
            },
            shasta: {
                rpc: 'https://api.shasta.trongrid.io',
                usdt: 'TG3XXyExBkPp9nzdajDZsozEu4BkaSJozs'
            },
            nile: {
                rpc: 'https://api.nileex.io',
                usdt: 'TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf'
            }
        };
    }
    
    /**
     * 初始化收集器管理器
     */
    async initialize() {
        try {
            console.log('🚀 初始化TRON收集器管理器...');
            
            await this.initializeTronWeb();
            await this.initializeEnergyManager();
            await this.initializeContracts();
            await this.loadUserWallets();
            
            console.log('✅ TRON收集器管理器初始化完成');
            this.emit('initialized');
            
        } catch (error) {
            console.error('❌ 初始化失败:', error.message);
            throw error;
        }
    }
    
    /**
     * 初始化TronWeb
     */
    async initializeTronWeb() {
        const network = this.config.network || 'shasta';
        const networkConfig = this.networkConfig[network];
        
        const privateKey = this.config.privateKey || process.env.TRON_PRIVATE_KEY;
        if (!privateKey) {
            throw new Error('TRON私钥未配置');
        }
        
        this.tronWeb = new TronWeb({
            fullHost: networkConfig.rpc,
            privateKey: privateKey
        });
        
        this.networkConfig.current = networkConfig;
        console.log(`🔗 TronWeb连接成功: ${network}`);
    }
    
    /**
     * 初始化TRON能量管理器
     */
    async initializeEnergyManager() {
        try {
            // 构造能量管理器配置
            const energyConfig = {
                blockchain: {
                    source_chains: [{
                        name: "TRON Network",
                        chain_id: 714,
                        rpc_url: this.networkConfig.current.rpc,
                        gas_station: this.config.energyProviders?.gasStation || {
                            enabled: false
                        },
                        catfee: this.config.energyProviders?.catfee || {
                            enabled: false
                        }
                    }]
                }
            };
            
            // 创建简单的logger
            const logger = {
                info: console.log,
                error: console.error,
                warn: console.warn
            };
            
            this.energyManager = new TronEnergyManager(energyConfig, logger);
            await this.energyManager.initialize();
            
            console.log('⚡ TRON能量管理器初始化完成');
            
        } catch (error) {
            console.warn('⚠️ 能量管理器初始化失败，将使用简化模式:', error.message);
            this.energyManager = null;
        }
    }
    
    /**
     * 初始化合约
     */
    async initializeContracts() {
        this.contracts = {
            factory: await this.tronWeb.contract().at(this.config.contracts.factory),
            collector: await this.tronWeb.contract().at(this.config.contracts.collector),
            treasury: this.config.contracts.treasury ? 
                await this.tronWeb.contract().at(this.config.contracts.treasury) : null
        };
        
        console.log('📋 合约连接成功');
    }
    
    /**
     * 创建用户钱包
     */
    async createUserWallet(userId) {
        try {
            console.log(`🔄 为用户 ${userId} 创建钱包...`);
            
            const userIdHex = this.tronWeb.toHex(userId);
            
            // 检查是否已存在
            const existingWallet = await this.contracts.factory.userWallets(userIdHex).call();
            if (existingWallet !== this.tronWeb.address.toHex('T000000000000000000000000000000000')) {
                const walletAddress = this.tronWeb.address.fromHex(existingWallet);
                this.userWallets.set(userId, walletAddress);
                
                return {
                    success: true,
                    exists: true,
                    userId: userId,
                    walletAddress: walletAddress
                };
            }
            
            // 确保有足够能量创建钱包
            await this.ensureCollectorEnergy(80000); // 创建钱包需要约8万能量
            
            // 创建新钱包
            const result = await this.contracts.factory.createWallet(userIdHex).send();
            
            const newWalletAddress = await this.contracts.factory.userWallets(userIdHex).call();
            const walletAddress = this.tronWeb.address.fromHex(newWalletAddress);
            
            this.userWallets.set(userId, walletAddress);
            
            // 激活用户钱包
            await this.activateUserWallet(walletAddress);
            
            console.log(`✅ 钱包创建成功: ${userId} -> ${walletAddress}`);
            
            this.emit('walletCreated', {
                userId: userId,
                walletAddress: walletAddress,
                txHash: result,
                activated: true
            });
            
            return {
                success: true,
                exists: false,
                userId: userId,
                walletAddress: walletAddress,
                txHash: result,
                activated: true
            };
            
        } catch (error) {
            console.error(`❌ 创建钱包失败:`, error.message);
            throw error;
        }
    }
    
    /**
     * 激活用户钱包 - 发送0.1 TRX激活
     */
    async activateUserWallet(walletAddress) {
        try {
            const activationAmount = 100000; // 0.1 TRX
            
            console.log(`🔥 激活钱包: ${walletAddress} (发送 0.1 TRX)`);
            
            // 检查钱包是否已激活
            const accountInfo = await this.tronWeb.trx.getAccount(walletAddress);
            if (accountInfo && accountInfo.balance !== undefined) {
                console.log(`ℹ️ 钱包 ${walletAddress} 已激活，跳过激活步骤`);
                return { success: true, alreadyActivated: true };
            }
            
            // 发送激活交易
            const txHash = await this.tronWeb.trx.sendTransaction(walletAddress, activationAmount);
            
            // 等待交易确认
            await this.waitForTransactionConfirmation(txHash);
            
            console.log(`✅ 钱包激活成功: ${walletAddress}`);
            
            return {
                success: true,
                alreadyActivated: false,
                txHash: txHash,
                activationAmount: activationAmount
            };
            
        } catch (error) {
            console.error(`❌ 钱包激活失败: ${walletAddress}`, error.message);
            
            // 激活失败不应该阻止钱包创建流程
            console.warn('⚠️ 激活失败，但钱包创建继续进行');
            return {
                success: false,
                error: error.message,
                warning: '钱包未激活，接收USDT前需要手动激活'
            };
        }
    }
    
    /**
     * 等待交易确认
     */
    async waitForTransactionConfirmation(txHash, maxWaitTime = 30000) {
        const startTime = Date.now();
        
        while (Date.now() - startTime < maxWaitTime) {
            try {
                const txInfo = await this.tronWeb.trx.getTransactionInfo(txHash);
                if (txInfo && txInfo.blockNumber) {
                    console.log(`✅ 交易已确认: ${txHash} (区块: ${txInfo.blockNumber})`);
                    return txInfo;
                }
                
                await new Promise(resolve => setTimeout(resolve, 2000));
                
            } catch (error) {
                await new Promise(resolve => setTimeout(resolve, 2000));
            }
        }
        
        throw new Error(`交易确认超时: ${txHash}`);
    }
    
    /**
     * 确保收集合约有足够的能量
     */
    async ensureCollectorEnergy(requiredEnergy = 120000) {
        try {
            if (!this.energyManager) {
                console.warn('⚠️ 能量管理器未初始化，跳过能量检查');
                return { success: true, skipped: true };
            }
            
            console.log(`⚡ 检查收集合约能量需求: ${requiredEnergy.toLocaleString()}`);
            
            // 使用能量管理器确保有足够能量
            const result = await this.energyManager.ensureEnergyAvailable(requiredEnergy);
            
            if (result.success) {
                console.log('✅ 收集合约能量准备完成');
            }
            
            return result;
            
        } catch (error) {
            console.error(`❌ 能量准备失败:`, error.message);
            throw error;
        }
    }
    
    /**
     * 批量收集用户资金
     */
    async executeBatchCollection(userIds, promoteCode = 'BATCH') {
        try {
            console.log(`🚀 开始批量收集 ${userIds.length} 个用户...`);
            
            // 预估批量操作的能量需求
            const estimatedEnergy = this.estimateBatchEnergyNeeds(userIds.length);
            console.log(`📊 预估能量需求: ${estimatedEnergy.toLocaleString()}`);
            
            // 确保收集合约有足够能量
            await this.ensureCollectorEnergy(estimatedEnergy);
            
            // 筛选有足够余额的用户
            const eligibleUsers = await this.getEligibleUsersForCollection(userIds);
            
            if (eligibleUsers.length === 0) {
                console.log('⚠️ 没有用户可以进行收集');
                return { success: true, collected: 0 };
            }
            
            console.log(`💰 ${eligibleUsers.length} 个用户可以进行收集`);
            
            // 执行批量收集
            const userIdsHex = eligibleUsers.map(id => this.tronWeb.toHex(id));
            const result = await this.contracts.collector.ultraBatchCollect(
                userIdsHex,
                this.tronWeb.fromUtf8(promoteCode)
            ).send();
            
            console.log(`✅ 批量收集完成: ${result}`);
            
            this.emit('batchCollectionSuccess', {
                userIds: eligibleUsers,
                txHash: result,
                method: 'Energy Rental'
            });
            
            return {
                success: true,
                txHash: result,
                userCount: eligibleUsers.length,
                method: 'Energy Rental'
            };
            
        } catch (error) {
            console.error(`❌ 批量收集失败:`, error.message);
            throw error;
        }
    }
    
    /**
     * 预估批量操作的能量需求
     */
    estimateBatchEnergyNeeds(userCount) {
        const baseEnergy = 20000; // 基础交易能量
        const perUserEnergy = 32000; // 每个转账操作
        const batchOverhead = 10000; // 批量操作额外开销
        const safetyBuffer = 0.2; // 20%安全缓冲
        
        const totalEnergy = baseEnergy + (userCount * perUserEnergy) + batchOverhead;
        return Math.ceil(totalEnergy * (1 + safetyBuffer));
    }
    
    /**
     * 获取符合收集条件的用户
     */
    async getEligibleUsersForCollection(userIds) {
        try {
            const eligible = [];
            const minAmount = this.collectorConfig.minCollectionAmount;
            
            // 检查用户余额
            for (const userId of userIds) {
                const walletAddress = this.userWallets.get(userId);
                if (walletAddress) {
                    const balance = await this.getUserUSDTBalance(walletAddress);
                    if (balance >= minAmount) {
                        eligible.push(userId);
                    }
                }
            }
            
            return eligible;
            
        } catch (error) {
            console.error('❌ 检查用户资格失败:', error.message);
            return [];
        }
    }
    
    /**
     * 获取用户USDT余额
     */
    async getUserUSDTBalance(walletAddress) {
        try {
            const usdtContract = await this.tronWeb.contract().at(this.networkConfig.current.usdt);
            const balance = await usdtContract.balanceOf(walletAddress).call();
            return parseInt(balance);
        } catch (error) {
            console.error(`❌ 获取余额失败: ${walletAddress}`, error.message);
            return 0;
        }
    }
    
    /**
     * 智能收集 - 自动选择最优策略
     */
    async executeSmartCollection(promoteCode = 'SMART') {
        try {
            console.log('🤖 开始智能收集...');
            
            // 获取所有用户ID
            const allUserIds = await this.contracts.factory.getAllUserIds().call();
            const userIds = allUserIds.map(id => this.tronWeb.toUtf8(id));
            
            if (userIds.length === 0) {
                console.log('ℹ️ 没有用户钱包需要收集');
                return { success: true, collected: 0, reason: 'no_users' };
            }
            
            // 检查哪些用户有足够余额需要收集
            const eligibleUsers = await this.getEligibleUsersForCollection(userIds);
            
            if (eligibleUsers.length === 0) {
                console.log('ℹ️ 没有用户达到收集阈值');
                return { success: true, collected: 0, reason: 'no_eligible_users' };
            }
            
            console.log(`📊 找到 ${eligibleUsers.length} 个用户需要收集`);
            
            // 智能选择最佳批量大小
            const optimalBatchSize = this.calculateOptimalBatchSize(eligibleUsers.length);
            console.log(`🎯 最优批量大小: ${optimalBatchSize}`);
            
            let totalCollected = 0;
            const results = [];
            
            // 分批处理
            for (let i = 0; i < eligibleUsers.length; i += optimalBatchSize) {
                const batch = eligibleUsers.slice(i, i + optimalBatchSize);
                console.log(`📦 处理批次 ${Math.floor(i/optimalBatchSize) + 1}: ${batch.length} 个用户`);
                
                try {
                    const batchResult = await this.executeBatchCollection(batch, promoteCode);
                    results.push(batchResult);
                    totalCollected += batchResult.userCount || 0;
                    
                    // 批次间间隔，避免网络拥堵
                    if (i + optimalBatchSize < eligibleUsers.length) {
                        console.log('⏸️ 批次间等待 3 秒...');
                        await new Promise(resolve => setTimeout(resolve, 3000));
                    }
                    
                } catch (batchError) {
                    console.error(`❌ 批次处理失败:`, batchError.message);
                    results.push({ success: false, error: batchError.message, batch: batch });
                }
            }
            
            console.log(`✅ 智能收集完成: 总共收集 ${totalCollected} 个用户`);
            
            this.emit('smartCollectionSuccess', {
                totalUsers: eligibleUsers.length,
                totalCollected: totalCollected,
                batchResults: results,
                method: 'Smart Energy Rental'
            });
            
            return {
                success: true,
                totalUsers: eligibleUsers.length,
                totalCollected: totalCollected,
                batchResults: results,
                method: 'Smart Energy Rental'
            };
            
        } catch (error) {
            console.error(`❌ 智能收集失败:`, error.message);
            throw error;
        }
    }
    
    /**
     * 计算最优批量大小
     */
    calculateOptimalBatchSize(totalUsers) {
        // 根据用户数量和网络状况动态调整批量大小
        if (totalUsers <= 10) return totalUsers; // 小量直接处理
        if (totalUsers <= 50) return 20;         // 中量分2-3批
        if (totalUsers <= 100) return 25;       // 大量分4-5批
        return 30;                               // 超大量每批最多30个
    }
    
    /**
     * 获取系统账户信息
     */
    async getSystemAccountInfo() {
        try {
            const collectorAccount = this.tronWeb.defaultAddress.hex;
            const collectorBase58 = this.tronWeb.address.fromHex(collectorAccount);
            
            // 获取能量信息
            const accountResources = await this.tronWeb.trx.getAccountResources(collectorAccount);
            const accountInfo = await this.tronWeb.trx.getAccount(collectorAccount);
            
            return {
                collector: {
                    address: collectorBase58,
                    addressHex: collectorAccount,
                    balance: accountInfo.balance || 0,
                    energy: {
                        current: accountResources.EnergyUsed || 0,
                        limit: accountResources.EnergyLimit || 0,
                        available: (accountResources.EnergyLimit || 0) - (accountResources.EnergyUsed || 0)
                    },
                    bandwidth: {
                        current: accountResources.NetUsed || 0,
                        limit: accountResources.NetLimit || 0,
                        available: (accountResources.NetLimit || 0) - (accountResources.NetUsed || 0)
                    }
                },
                energyStrategy: {
                    description: "能量租用到收集合约账户",
                    account: collectorBase58,
                    providers: this.energyManager ? "多平台能量租用" : "简化模式"
                }
            };
            
        } catch (error) {
            console.error('❌ 获取系统账户信息失败:', error.message);
            return null;
        }
    }
    
    /**
     * 获取统计信息
     */
    async getCollectorStats() {
        try {
            const stats = await this.contracts.collector.getStats().call();
            
            return {
                collector: {
                    totalCollected: parseInt(stats._totalCollected),
                    totalCollections: parseInt(stats._totalCollections),
                    lastCollectionTime: parseInt(stats._lastCollectionTime),
                    currentBalance: parseInt(stats._currentBalance),
                    collectionThreshold: parseInt(stats._collectionThreshold)
                },
                energy: {
                    provider: this.energyManager ? "多平台租用" : "简化模式",
                    strategy: "能量租用到收集合约"
                },
                wallets: {
                    totalWallets: this.userWallets.size
                }
            };
            
        } catch (error) {
            console.error('❌ 获取统计信息失败:', error.message);
            return null;
        }
    }
    
    /**
     * 加载用户钱包映射
     */
    async loadUserWallets() {
        try {
            const allUserIds = await this.contracts.factory.getAllUserIds().call();
            
            for (const userIdHex of allUserIds) {
                const userId = this.tronWeb.toUtf8(userIdHex);
                const walletHex = await this.contracts.factory.userWallets(userIdHex).call();
                const walletAddress = this.tronWeb.address.fromHex(walletHex);
                
                this.userWallets.set(userId, walletAddress);
            }
            
            console.log(`✅ 已加载 ${this.userWallets.size} 个用户钱包映射`);
            
        } catch (error) {
            console.warn('⚠️ 加载用户钱包映射失败:', error.message);
        }
    }
    
    /**
     * 清理资源
     */
    async cleanup() {
        console.log('🧹 清理收集器管理器资源...');
        
        this.isMonitoring = false;
        this.userWallets.clear();
        this.contracts = {};
        this.tronWeb = null;
        
        console.log('✅ 收集器管理器清理完成');
        this.emit('cleanup');
    }
}

module.exports = { TronCollectorManager };