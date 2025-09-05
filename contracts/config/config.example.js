// TRON收集器配置示例文件
module.exports = {
    // 网络配置
    network: 'shasta', // 'mainnet' | 'shasta' | 'nile'
    
    // 私钥配置（生产环境应使用环境变量）
    privateKey: process.env.TRON_PRIVATE_KEY,
    
    // TRON多能量提供商配置 - 提高可靠性
    energyProviders: {
        gasStation: {
            enabled: process.env.TRON_GAS_STATION_ENABLED === 'true',
            app_id: process.env.TRON_GAS_STATION_APP_ID,
            secret: process.env.TRON_GAS_STATION_SECRET
        },
        catfee: {
            enabled: process.env.TRON_CATFEE_ENABLED === 'true',
            api_key: process.env.TRON_CATFEE_API_KEY,
            api_secret: process.env.TRON_CATFEE_API_SECRET,
            base_url: process.env.TRON_CATFEE_BASE_URL || 'https://api.catfee.com'
        },
        tronscan: {
            enabled: process.env.TRON_TRONSCAN_ENABLED === 'true',
            api_key: process.env.TRON_TRONSCAN_API_KEY,
            base_url: process.env.TRON_TRONSCAN_BASE_URL || 'https://api.tronscan.org'
        },
        tronlink: {
            enabled: process.env.TRON_TRONLINK_ENABLED === 'true',
            api_key: process.env.TRON_TRONLINK_API_KEY,
            base_url: process.env.TRON_TRONLINK_BASE_URL
        },
        justswap: {
            enabled: process.env.TRON_JUSTSWAP_ENABLED === 'true',
            api_key: process.env.TRON_JUSTSWAP_API_KEY,
            base_url: process.env.TRON_JUSTSWAP_BASE_URL
        }
    },
    
    // 合约地址（部署后填入）
    contracts: {
        factory: '', // TronUserWalletFactory合约地址
        collector: '', // OptimizedFundsCollector合约地址
        treasury: '', // Treasury合约地址（可选）
        usdt: {
            mainnet: 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t',
            shasta: 'TG3XXyExBkPp9nzdajDZsozEu4BkaSJozs',
            nile: 'TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf'
        }
    },
    
    // 收集器参数
    collector: {
        // 收集阈值（单位：sun，1 USDT = 1000000 sun）
        collectionThreshold: 10000000, // 10 USDT
        
        // 最小收集金额
        minCollectionAmount: 1000000, // 1 USDT
        
        // 批量处理限制
        batchSizeLimit: 50,
        
        // 自动收集间隔（毫秒）
        autoCollectionInterval: 3600000, // 1小时
        
        // 推广码
        defaultPromoteCode: 'AUTO01'
    },
    
    // 监听器配置
    monitor: {
        // 余额检查间隔（毫秒）
        balanceCheckInterval: 30000, // 30秒
        
        // 是否启动时自动开始监听
        autoStartMonitoring: true,
        
        // 是否启动时自动开始收集
        autoStartCollection: false
    },
    
    // 网络配置
    networks: {
        mainnet: {
            name: 'TRON Mainnet',
            rpc: 'https://api.trongrid.io',
            explorerUrl: 'https://tronscan.org',
            chainId: 728126428
        },
        shasta: {
            name: 'TRON Shasta Testnet',
            rpc: 'https://api.shasta.trongrid.io',
            explorerUrl: 'https://shasta.tronscan.org',
            chainId: 2494104990
        },
        nile: {
            name: 'TRON Nile Testnet', 
            rpc: 'https://nile.trongrid.io',
            explorerUrl: 'https://nile.tronscan.org',
            chainId: 3448148188
        }
    },
    
    // 日志配置
    logging: {
        level: 'info', // 'debug' | 'info' | 'warn' | 'error'
        enableFileLogging: true,
        logFilePath: './logs/tron-collector.log',
        maxLogFileSize: '10MB',
        maxLogFiles: 5
    },
    
    // 安全配置
    security: {
        // 授权的收集员地址（除了owner外）
        authorizedCollectors: [],
        
        // 紧急停止开关
        emergencyStopEnabled: true,
        
        // 最大Gas费限制（TRX）
        maxGasLimit: 1000
    },
    
    // 性能配置
    performance: {
        // 并发限制
        maxConcurrentRequests: 10,
        
        // 请求超时（毫秒）
        requestTimeout: 30000,
        
        // 重试次数
        maxRetries: 3,
        
        // 重试延迟（毫秒）
        retryDelay: 1000
    },
    
    // 通知配置
    notifications: {
        // 是否启用通知
        enabled: false,
        
        // 通知方式
        methods: {
            webhook: {
                enabled: false,
                url: '',
                secret: ''
            },
            email: {
                enabled: false,
                smtp: {
                    host: '',
                    port: 587,
                    secure: false,
                    auth: {
                        user: '',
                        pass: ''
                    }
                },
                from: '',
                to: []
            }
        },
        
        // 通知事件
        events: {
            walletCreated: true,
            paymentReceived: true,
            collectionCompleted: true,
            errorOccurred: true,
            dailySummary: true
        }
    },
    
    // 数据存储配置
    storage: {
        // 是否启用数据持久化
        enabled: true,
        
        // 存储类型 'file' | 'redis' | 'mongodb'
        type: 'file',
        
        // 文件存储配置
        file: {
            dataDir: './data',
            backupEnabled: true,
            backupInterval: 86400000 // 24小时
        },
        
        // Redis配置
        redis: {
            host: 'localhost',
            port: 6379,
            password: '',
            db: 0
        },
        
        // MongoDB配置
        mongodb: {
            url: 'mongodb://localhost:27017',
            database: 'tron_collector',
            collection: 'user_wallets'
        }
    },
    
    // 开发/测试配置
    development: {
        // 是否为开发模式
        isDevelopment: process.env.NODE_ENV !== 'production',
        
        // 测试用户列表
        testUsers: [
            'test_user_001',
            'test_user_002',
            'test_user_003',
            'test_user_004',
            'test_user_005'
        ],
        
        // 模拟数据
        mockData: {
            enabled: false,
            mockPayments: true,
            mockBalances: true
        },
        
        // 调试配置
        debug: {
            logTransactions: true,
            logEvents: true,
            logBalanceChanges: true
        }
    }
};
