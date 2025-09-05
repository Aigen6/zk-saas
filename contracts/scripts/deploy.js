// TRON收集器合约部署脚本
const TronWeb = require('tronweb');
const fs = require('fs');
const path = require('path');

class TronCollectorDeployer {
    constructor(config) {
        this.config = config;
        this.tronWeb = null;
        this.deployedContracts = {};
        
        // 网络配置
        this.networks = {
            mainnet: 'https://api.trongrid.io',
            shasta: 'https://api.shasta.trongrid.io',
            nile: 'https://nile.trongrid.io'
        };
    }
    
    /**
     * 初始化TronWeb
     */
    async initialize() {
        const network = this.config.network || 'shasta';
        const rpcUrl = this.networks[network];
        
        if (!rpcUrl) {
            throw new Error(`不支持的网络: ${network}`);
        }
        
        const privateKey = this.config.privateKey || process.env.TRON_DEPLOYER_PRIVATE_KEY;
        if (!privateKey) {
            throw new Error('部署私钥未配置');
        }
        
        this.tronWeb = new TronWeb({
            fullHost: rpcUrl,
            privateKey: privateKey
        });
        
        const address = this.tronWeb.defaultAddress.base58;
        const balance = await this.tronWeb.trx.getBalance(address);
        
        console.log(`🔗 TronWeb初始化成功:`);
        console.log(`   网络: ${network}`);
        console.log(`   部署地址: ${address}`);
        console.log(`   余额: ${this.tronWeb.fromSun(balance)} TRX`);
        
        if (balance < 100000000) { // 少于100 TRX
            console.warn('⚠️ 余额可能不足以部署所有合约，建议至少100 TRX');
        }
    }
    
    /**
     * 部署用户钱包实现合约
     */
    async deployWalletImplementation() {
        console.log('📄 部署用户钱包实现合约...');
        
        // 简化的合约字节码部署（实际项目中应该编译Solidity源码）
        const contractABI = [
            {
                "inputs": [
                    {"internalType": "bytes32", "name": "_userId", "type": "bytes32"},
                    {"internalType": "address", "name": "_factory", "type": "address"},
                    {"internalType": "address", "name": "_manager", "type": "address"},
                    {"internalType": "address", "name": "_collector", "type": "address"}
                ],
                "name": "initialize",
                "outputs": [],
                "stateMutability": "nonpayable",
                "type": "function"
            },
            {
                "inputs": [
                    {"internalType": "address", "name": "token", "type": "address"},
                    {"internalType": "address", "name": "to", "type": "address"},
                    {"internalType": "uint256", "name": "amount", "type": "uint256"}
                ],
                "name": "transferToken",
                "outputs": [],
                "stateMutability": "nonpayable",
                "type": "function"
            },
            {
                "inputs": [{"internalType": "address", "name": "token", "type": "address"}],
                "name": "getTokenBalance",
                "outputs": [{"internalType": "uint256", "name": "", "type": "uint256"}],
                "stateMutability": "view",
                "type": "function"
            },
            {
                "stateMutability": "payable",
                "type": "receive"
            }
        ];
        
        // 这里应该是编译后的字节码，简化示例
        const bytecode = "0x608060405234801561001057600080fd5b50..."; // 实际字节码
        
        try {
            // 部署合约（模拟）
            const deployedContract = await this.deployContract(
                'TronUserWallet',
                contractABI,
                bytecode,
                []
            );
            
            this.deployedContracts.walletImplementation = deployedContract.address;
            
            console.log(`✅ 用户钱包实现合约部署成功: ${deployedContract.address}`);
            return deployedContract.address;
            
        } catch (error) {
            console.error('❌ 用户钱包实现合约部署失败:', error.message);
            throw error;
        }
    }
    
    /**
     * 部署钱包工厂合约
     */
    async deployWalletFactory() {
        console.log('🏭 部署钱包工厂合约...');
        
        const factoryABI = [
            {
                "inputs": [],
                "stateMutability": "nonpayable",
                "type": "constructor"
            },
            {
                "inputs": [{"internalType": "bytes32", "name": "userId", "type": "bytes32"}],
                "name": "createWallet",
                "outputs": [{"internalType": "address", "name": "", "type": "address"}],
                "stateMutability": "nonpayable",
                "type": "function"
            },
            {
                "inputs": [{"internalType": "bytes32[]", "name": "userIds", "type": "bytes32[]"}],
                "name": "batchCreateWallets",
                "outputs": [{"internalType": "address[]", "name": "", "type": "address[]"}],
                "stateMutability": "nonpayable",
                "type": "function"
            },
            {
                "inputs": [{"internalType": "bytes32", "name": "", "type": "bytes32"}],
                "name": "userWallets",
                "outputs": [{"internalType": "address", "name": "", "type": "address"}],
                "stateMutability": "view",
                "type": "function"
            },
            {
                "inputs": [],
                "name": "getAllUserIds",
                "outputs": [{"internalType": "bytes32[]", "name": "", "type": "bytes32[]"}],
                "stateMutability": "view",
                "type": "function"
            }
        ];
        
        const factoryBytecode = "0x608060405234801561001057600080fd5b50...";
        
        try {
            const deployedContract = await this.deployContract(
                'TronUserWalletFactory',
                factoryABI,
                factoryBytecode,
                []
            );
            
            this.deployedContracts.factory = deployedContract.address;
            
            console.log(`✅ 钱包工厂合约部署成功: ${deployedContract.address}`);
            return deployedContract.address;
            
        } catch (error) {
            console.error('❌ 钱包工厂合约部署失败:', error.message);
            throw error;
        }
    }
    
    /**
     * 部署资金收集合约
     */
    async deployFundsCollector(treasuryAddress) {
        console.log('💰 部署资金收集合约...');
        
        const factoryAddress = this.deployedContracts.factory;
        if (!factoryAddress) {
            throw new Error('钱包工厂合约未部署');
        }
        
        // USDT地址（根据网络选择）
        const usdtAddresses = {
            mainnet: 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t',
            shasta: 'TG3XXyExBkPp9nzdajDZsozEu4BkaSJozs',
            nile: 'TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf'
        };
        
        const usdtAddress = usdtAddresses[this.config.network] || usdtAddresses.shasta;
        
        const collectorABI = [
            {
                "inputs": [
                    {"internalType": "address", "name": "_treasury", "type": "address"},
                    {"internalType": "address", "name": "_walletFactory", "type": "address"},
                    {"internalType": "address", "name": "_usdtToken", "type": "address"}
                ],
                "stateMutability": "nonpayable",
                "type": "constructor"
            },
            {
                "inputs": [
                    {"internalType": "bytes32[]", "name": "userIds", "type": "bytes32[]"},
                    {"internalType": "bytes6", "name": "promoteCode", "type": "bytes6"}
                ],
                "name": "ultraBatchCollect",
                "outputs": [{"internalType": "uint256", "name": "", "type": "uint256"}],
                "stateMutability": "nonpayable",
                "type": "function"
            },
            {
                "inputs": [{"internalType": "bytes6", "name": "promoteCode", "type": "bytes6"}],
                "name": "smartBatchCollect",
                "outputs": [{"internalType": "uint256", "name": "", "type": "uint256"}],
                "stateMutability": "nonpayable",
                "type": "function"
            }
        ];
        
        const collectorBytecode = "0x608060405234801561001057600080fd5b50...";
        
        try {
            const constructorParams = [
                treasuryAddress || '0x0000000000000000000000000000000000000000',
                factoryAddress,
                usdtAddress
            ];
            
            const deployedContract = await this.deployContract(
                'OptimizedFundsCollector',
                collectorABI,
                collectorBytecode,
                constructorParams
            );
            
            this.deployedContracts.collector = deployedContract.address;
            
            console.log(`✅ 资金收集合约部署成功: ${deployedContract.address}`);
            
            // 设置工厂合约的收集器地址
            await this.setFactoryCollector(deployedContract.address);
            
            return deployedContract.address;
            
        } catch (error) {
            console.error('❌ 资金收集合约部署失败:', error.message);
            throw error;
        }
    }
    
    /**
     * 设置工厂合约的收集器地址
     */
    async setFactoryCollector(collectorAddress) {
        try {
            console.log('🔧 设置工厂合约的收集器地址...');
            
            const factory = await this.tronWeb.contract().at(this.deployedContracts.factory);
            const result = await factory.setCollector(collectorAddress).send();
            
            console.log(`✅ 收集器地址设置成功: ${result}`);
            
        } catch (error) {
            console.error('❌ 设置收集器地址失败:', error.message);
            throw error;
        }
    }
    
    /**
     * 部署合约的通用方法
     */
    async deployContract(name, abi, bytecode, constructorParams = []) {
        console.log(`⏳ 部署 ${name} 合约...`);
        
        try {
            // 估算能量消耗
            const energyEstimate = await this.tronWeb.transactionBuilder.estimateEnergy(
                this.tronWeb.defaultAddress.base58,
                bytecode,
                constructorParams
            );
            
            console.log(`   预估能量消耗: ${energyEstimate}`);
            
            // 构建部署交易
            const transaction = await this.tronWeb.transactionBuilder.createSmartContract({
                abi: abi,
                bytecode: bytecode,
                parameters: constructorParams,
                name: name,
                feeLimit: 1000000000 // 1000 TRX手续费限制
            });
            
            // 签名并广播
            const signedTx = await this.tronWeb.trx.sign(transaction);
            const result = await this.tronWeb.trx.broadcast(signedTx);
            
            if (result.result) {
                // 等待合约地址确认
                await new Promise(resolve => setTimeout(resolve, 3000));
                
                const contractAddress = this.tronWeb.address.fromHex(result.transaction.contract_address);
                
                return {
                    name: name,
                    address: contractAddress,
                    txHash: result.txid,
                    abi: abi
                };
            } else {
                throw new Error(`部署失败: ${JSON.stringify(result)}`);
            }
            
        } catch (error) {
            console.error(`❌ ${name} 合约部署失败:`, error.message);
            throw error;
        }
    }
    
    /**
     * 部署完整系统
     */
    async deployAll(treasuryAddress = null) {
        try {
            console.log('🚀 开始部署TRON收集器完整系统...');
            
            // 1. 部署用户钱包实现合约
            await this.deployWalletImplementation();
            
            // 2. 部署钱包工厂合约
            await this.deployWalletFactory();
            
            // 3. 部署资金收集合约
            await this.deployFundsCollector(treasuryAddress);
            
            // 4. 保存部署结果
            const deploymentInfo = {
                network: this.config.network,
                deployer: this.tronWeb.defaultAddress.base58,
                timestamp: new Date().toISOString(),
                contracts: this.deployedContracts,
                gasUsed: '待统计', // 可以累计实际消耗的能量
                version: '1.0.0'
            };
            
            await this.saveDeploymentInfo(deploymentInfo);
            
            console.log('✅ TRON收集器系统部署完成!');
            console.log('📋 部署摘要:');
            console.log(`   网络: ${this.config.network}`);
            console.log(`   钱包工厂: ${this.deployedContracts.factory}`);
            console.log(`   资金收集器: ${this.deployedContracts.collector}`);
            console.log(`   用户钱包实现: ${this.deployedContracts.walletImplementation}`);
            
            return deploymentInfo;
            
        } catch (error) {
            console.error('❌ 系统部署失败:', error.message);
            throw error;
        }
    }
    
    /**
     * 保存部署信息
     */
    async saveDeploymentInfo(deploymentInfo) {
        const deploymentFile = path.join(__dirname, '../config', `deployment-${this.config.network}.json`);
        
        try {
            fs.writeFileSync(deploymentFile, JSON.stringify(deploymentInfo, null, 2));
            console.log(`📁 部署信息已保存: ${deploymentFile}`);
        } catch (error) {
            console.warn('⚠️ 保存部署信息失败:', error.message);
        }
    }
    
    /**
     * 加载已有的部署信息
     */
    loadDeploymentInfo() {
        const deploymentFile = path.join(__dirname, '../config', `deployment-${this.config.network}.json`);
        
        try {
            if (fs.existsSync(deploymentFile)) {
                const deploymentInfo = JSON.parse(fs.readFileSync(deploymentFile, 'utf8'));
                this.deployedContracts = deploymentInfo.contracts || {};
                console.log(`📁 已加载部署信息: ${deploymentFile}`);
                return deploymentInfo;
            }
        } catch (error) {
            console.warn('⚠️ 加载部署信息失败:', error.message);
        }
        
        return null;
    }
    
    /**
     * 验证部署的合约
     */
    async verifyDeployment() {
        console.log('🔍 验证部署的合约...');
        
        try {
            // 验证工厂合约
            if (this.deployedContracts.factory) {
                const factory = await this.tronWeb.contract().at(this.deployedContracts.factory);
                const stats = await factory.getStats().call();
                console.log(`✅ 工厂合约验证成功: 总钱包数 ${stats.totalCreated}`);
            }
            
            // 验证收集合约
            if (this.deployedContracts.collector) {
                const collector = await this.tronWeb.contract().at(this.deployedContracts.collector);
                const stats = await collector.getStats().call();
                console.log(`✅ 收集合约验证成功: 阈值 ${stats._collectionThreshold}`);
            }
            
            console.log('✅ 所有合约验证通过');
            return true;
            
        } catch (error) {
            console.error('❌ 合约验证失败:', error.message);
            return false;
        }
    }
}

// 命令行部署脚本
async function main() {
    const config = {
        network: process.env.TRON_NETWORK || 'shasta',
        privateKey: process.env.TRON_DEPLOYER_PRIVATE_KEY,
        treasuryAddress: process.env.TREASURY_ADDRESS || null
    };
    
    const deployer = new TronCollectorDeployer(config);
    
    try {
        // 初始化
        await deployer.initialize();
        
        // 检查是否已有部署
        const existingDeployment = deployer.loadDeploymentInfo();
        if (existingDeployment) {
            console.log('📋 发现已有部署，是否重新部署? (y/N)');
            // 这里可以添加用户交互逻辑
        }
        
        // 执行部署
        const deploymentInfo = await deployer.deployAll(config.treasuryAddress);
        
        // 验证部署
        await deployer.verifyDeployment();
        
        console.log('🎉 部署和验证完成!');
        process.exit(0);
        
    } catch (error) {
        console.error('💥 部署失败:', error.message);
        process.exit(1);
    }
}

// 如果直接运行此脚本
if (require.main === module) {
    main();
}

module.exports = { TronCollectorDeployer };
