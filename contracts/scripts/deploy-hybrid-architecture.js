#!/usr/bin/env node

/**
 * 混合架构合约部署脚本 - 通用EVM版本
 * 部署顺序：UserWallet -> GlobalWalletFactory -> EnterpriseCollector -> 配置企业
 */

const { ethers } = require('ethers');
const fs = require('fs');
const path = require('path');

// 配置文件
const config = {
    // 网络配置
    network: {
        name: process.env.NETWORK_NAME || 'localhost',
        rpcUrl: process.env.RPC_URL || 'http://127.0.0.1:8545',
        chainId: parseInt(process.env.CHAIN_ID) || 31337,
    },
    
    // 部署账户私钥
    privateKey: process.env.DEPLOYER_PRIVATE_KEY,
    
    // 企业配置
    enterprises: [
        {
            id: 'enterprise_001',
            name: 'Test Enterprise 1',
            treasuryAddress: process.env.ENTERPRISE1_TREASURY || '0x742d35Cc6634C0532925a3b8D0C02a3d0f79e9b1',
            operatorPrivateKey: process.env.ENTERPRISE1_OPERATOR_KEY,
        },
        {
            id: 'enterprise_002', 
            name: 'Test Enterprise 2',
            treasuryAddress: process.env.ENTERPRISE2_TREASURY || '0x742d35Cc6634C0532925a3b8D0C02a3d0f79e9b2',
            operatorPrivateKey: process.env.ENTERPRISE2_OPERATOR_KEY,
        }
    ],
    
    // Token配置
    tokens: {
        USDT: process.env.USDT_ADDRESS || '0xdAC17F958D2ee523a2206206994597C13D831ec7', // ETH USDT
        USDC: process.env.USDC_ADDRESS || '0xA0b86a33E6417c0C5C2B0F0D5b8b5F9e8a3B1234', // ETH USDC
        // Native ETH 使用 address(0)
    },
    
    // 收集配置
    defaultCollectionConfig: {
        USDT: {
            amountThreshold: '10000000000000000000000', // 10,000 USDT (18位小数)
            timeThreshold: 24 * 3600, // 24小时
            minAmount: '100000000000000000000', // 100 USDT
            enabled: true
        },
        ETH: {
            amountThreshold: '10000000000000000000000', // 10,000 ETH (18位小数)
            timeThreshold: 48 * 3600, // 48小时 
            minAmount: '1000000000000000000', // 1 ETH
            enabled: true
        }
    }
};

class HybridArchitectureDeployer {
    constructor() {
        if (!config.privateKey) {
            throw new Error('DEPLOYER_PRIVATE_KEY environment variable is required');
        }
        
        this.provider = new ethers.JsonRpcProvider(config.network.rpcUrl);
        this.signer = new ethers.Wallet(config.privateKey, this.provider);
        
        this.deploymentLog = {
            timestamp: new Date().toISOString(),
            network: config.network,
            globalContracts: {},
            enterpriseContracts: {},
            configuration: {}
        };
    }

    /**
     * 主部署流程
     */
    async deploy() {
        console.log('🚀 开始部署混合架构合约...\n');
        
        try {
            // 1. 部署 UserWallet 实现合约
            await this.deployUserWalletImplementation();
            
            // 2. 部署全局钱包工厂
            await this.deployGlobalWalletFactory();
            
            // 3. 为每个企业部署收集合约
            for (const enterprise of config.enterprises) {
                await this.deployEnterpriseCollector(enterprise);
            }
            
            // 4. 配置企业授权
            await this.configureEnterprises();
            
            // 5. 验证部署
            await this.verifyDeployment();
            
            // 6. 保存部署记录
            await this.saveDeploymentLog();
            
            console.log('✅ 混合架构部署完成！\n');
            this.printDeploymentSummary();
            
        } catch (error) {
            console.error('❌ 部署失败:', error);
            throw error;
        }
    }

    /**
     * 部署 UserWallet 实现合约
     */
    async deployUserWalletImplementation() {
        console.log('📦 部署 UserWallet 实现合约...');
        
        const UserWallet = await ethers.getContractFactory('UserWallet', this.signer);
        const userWalletImpl = await UserWallet.deploy();
        await userWalletImpl.waitForDeployment();
        
        const address = await userWalletImpl.getAddress();
        console.log(`✅ UserWallet 实现合约部署成功: ${address}`);
        
        this.deploymentLog.globalContracts.userWalletImplementation = {
            address,
            txHash: userWalletImpl.deploymentTransaction().hash,
            deployedAt: new Date().toISOString()
        };
        
        this.userWalletImpl = userWalletImpl;
        return address;
    }

    /**
     * 部署全局钱包工厂
     */
    async deployGlobalWalletFactory() {
        console.log('📦 部署全局钱包工厂...');
        
        const GlobalWalletFactory = await ethers.getContractFactory('GlobalWalletFactory', this.signer);
        const globalWalletFactory = await GlobalWalletFactory.deploy(
            this.deploymentLog.globalContracts.userWalletImplementation.address
        );
        await globalWalletFactory.waitForDeployment();
        
        const address = await globalWalletFactory.getAddress();
        console.log(`✅ 全局钱包工厂部署成功: ${address}`);
        
        this.deploymentLog.globalContracts.walletFactory = {
            address,
            txHash: globalWalletFactory.deploymentTransaction().hash,
            deployedAt: new Date().toISOString()
        };
        
        this.globalWalletFactory = globalWalletFactory;
        return address;
    }

    /**
     * 为企业部署收集合约
     */
    async deployEnterpriseCollector(enterprise) {
        console.log(`📦 为企业 ${enterprise.name} 部署收集合约...`);
        
        const EnterpriseCollector = await ethers.getContractFactory('EnterpriseCollector', this.signer);
        const enterpriseIdBytes32 = ethers.encodeBytes32String(enterprise.id);
        
        let operatorAddress;
        if (enterprise.operatorPrivateKey) {
            const operatorWallet = new ethers.Wallet(enterprise.operatorPrivateKey);
            operatorAddress = operatorWallet.address;
        } else {
            operatorAddress = this.signer.address; // 使用部署者作为默认操作员
        }
        
        const enterpriseCollector = await EnterpriseCollector.deploy(
            enterpriseIdBytes32,
            this.deploymentLog.globalContracts.walletFactory.address,
            operatorAddress
        );
        await enterpriseCollector.waitForDeployment();
        
        const address = await enterpriseCollector.getAddress();
        console.log(`✅ 企业 ${enterprise.name} 收集合约部署成功: ${address}`);
        
        this.deploymentLog.enterpriseContracts[enterprise.id] = {
            name: enterprise.name,
            collectorAddress: address,
            operatorAddress,
            txHash: enterpriseCollector.deploymentTransaction().hash,
            deployedAt: new Date().toISOString()
        };
        
        return address;
    }

    /**
     * 配置企业授权
     */
    async configureEnterprises() {
        console.log('⚙️ 配置企业授权...');
        
        for (const enterprise of config.enterprises) {
            await this.configureEnterprise(enterprise);
        }
    }

    /**
     * 配置单个企业
     */
    async configureEnterprise(enterprise) {
        console.log(`⚙️ 配置企业: ${enterprise.name}`);
        
        const collectorAddress = this.deploymentLog.enterpriseContracts[enterprise.id].collectorAddress;
        
        // 在全局工厂中授权企业收集合约
        const tx = await this.globalWalletFactory.authorizeEnterpriseCollector(collectorAddress);
        await tx.wait();
        
        console.log(`✅ 企业 ${enterprise.name} 授权成功, TxHash: ${tx.hash}`);
        
        this.deploymentLog.configuration[enterprise.id] = {
            authorized: true,
            authorizeTxHash: tx.hash,
            configuredAt: new Date().toISOString()
        };
    }

    /**
     * 验证部署
     */
    async verifyDeployment() {
        console.log('🔍 验证部署结果...');
        
        // 验证全局工厂
        const masterOperator = await this.globalWalletFactory.masterOperator();
        console.log(`✅ 全局工厂验证成功, Master Operator: ${masterOperator}`);
        
        // 验证每个企业
        for (const enterprise of config.enterprises) {
            const collectorAddress = this.deploymentLog.enterpriseContracts[enterprise.id].collectorAddress;
            const isAuthorized = await this.globalWalletFactory.authorizedEnterpriseCollectors(collectorAddress);
            
            console.log(`✅ 企业 ${enterprise.name} 验证成功, 授权状态: ${isAuthorized}`);
        }
    }

    /**
     * 保存部署记录
     */
    async saveDeploymentLog() {
        const deployDir = path.join(__dirname, '../deployments');
        const logPath = path.join(deployDir, `hybrid-deployment-${Date.now()}.json`);
        
        // 确保目录存在
        if (!fs.existsSync(deployDir)) {
            fs.mkdirSync(deployDir, { recursive: true });
        }
        
        fs.writeFileSync(logPath, JSON.stringify(this.deploymentLog, null, 2));
        console.log(`📋 部署记录已保存: ${logPath}`);
    }

    /**
     * 打印部署摘要
     */
    printDeploymentSummary() {
        console.log('\n📊 部署摘要:');
        console.log('='.repeat(50));
        console.log(`🏭 UserWallet 实现: ${this.deploymentLog.globalContracts.userWalletImplementation.address}`);
        console.log(`🏭 全局钱包工厂: ${this.deploymentLog.globalContracts.walletFactory.address}`);
        
        console.log('\n🏢 企业合约:');
        Object.entries(this.deploymentLog.enterpriseContracts).forEach(([id, info]) => {
            console.log(`  ${info.name}:`);
            console.log(`    收集合约: ${info.collectorAddress}`);
            console.log(`    操作员: ${info.operatorAddress}`);
        });
        
        console.log('\n🔧 配置状态:');
        Object.entries(this.deploymentLog.configuration).forEach(([id, config]) => {
            console.log(`  ${id}: 已授权=${config.authorized}`);
        });
        
        console.log('\n📝 使用说明:');
        console.log('1. 使用 GlobalWalletFactory.createWallet(enterpriseId, userId) 创建用户钱包');
        console.log('2. 钱包会自动向对应的企业收集合约发送事件');
        console.log('3. 收集合约可以批量收集资金到Treasury');
        console.log('4. 查看部署记录文件获取详细地址信息');
    }

    /**
     * 创建测试钱包
     */
    async createTestWallets() {
        console.log('\n🧪 创建测试钱包...');
        
        for (const enterprise of config.enterprises) {
            const enterpriseIdBytes32 = ethers.encodeBytes32String(enterprise.id);
            const collectorAddress = this.deploymentLog.enterpriseContracts[enterprise.id].collectorAddress;
            
            // 连接到企业收集合约
            const EnterpriseCollector = await ethers.getContractFactory('EnterpriseCollector', this.signer);
            const collectorContract = EnterpriseCollector.attach(collectorAddress);
            
            // 为每个企业创建3个测试用户钱包
            for (let i = 1; i <= 3; i++) {
                const userId = `user_${i}`;
                const userIdBytes32 = ethers.encodeBytes32String(userId);
                
                const tx = await collectorContract.createUserWallet(userIdBytes32);
                await tx.wait();
                
                const walletAddress = await this.globalWalletFactory.getWalletAddress(
                    enterpriseIdBytes32,
                    userIdBytes32
                );
                
                console.log(`  ✅ ${enterprise.name} - ${userId}: ${walletAddress}`);
            }
        }
    }
}

// 主执行函数
async function main() {
    try {
        const deployer = new HybridArchitectureDeployer();
        await deployer.deploy();
        
        // 可选：创建测试钱包
        if (process.argv.includes('--create-test-wallets')) {
            await deployer.createTestWallets();
        }
        
    } catch (error) {
        console.error('部署失败:', error);
        process.exit(1);
    }
}

// 如果直接运行此脚本
if (require.main === module) {
    main();
}

module.exports = HybridArchitectureDeployer;