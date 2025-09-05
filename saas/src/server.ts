/**
 * Paymaster SaaS API 主服务器
 */
import express, { Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import swaggerJsdoc from 'swagger-jsdoc';
import swaggerUi from 'swagger-ui-express';

import config from './config';
import logger, { createLogger } from './utils/logger';
import { CryptoUtils } from './utils/crypto';
import { initializeDatabase } from './models';
import routes from './routes';

const app: Express = express();
const serverLogger = createLogger('Server');

// ==================== 中间件配置 ====================

// 安全中间件
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https:"],
    },
  },
}));

// CORS配置
app.use(cors({
  origin: function (origin, callback) {
    // 允许无origin的请求（移动应用等）
    if (!origin) return callback(null, true);
    
    // 在生产环境中，这里应该配置允许的域名列表
    if (config.nodeEnv === 'development') {
      return callback(null, true);
    }
    
    // 生产环境域名白名单
    const allowedOrigins = [
      'https://frontend.priswap.network',
      'https://api.priswap.network',
    ];
    
    if (allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    
    return callback(new Error('CORS policy violation'), false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'X-Paymaster-ApiKey',
    'X-Paymaster-Timestamp',
    'X-Paymaster-Nonce',
    'X-Paymaster-Signature'
  ]
}));

// 压缩响应
app.use(compression());

// 请求日志
app.use(morgan('combined', {
  stream: {
    write: (message: string) => {
      logger.info(message.trim());
    }
  }
}));

// 解析请求体
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// 限流配置
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15分钟
  max: 1000, // 每个IP最多1000个请求
  message: {
    success: false,
    message: '请求过于频繁，请稍后再试',
    timestamp: Date.now(),
  },
  standardHeaders: true,
  legacyHeaders: false,
});

app.use('/api/external', limiter);

// ==================== Swagger文档配置 ====================

const swaggerOptions = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Paymaster SaaS API',
      version: '1.0.0',
      description: 'Paymaster隐私收付款系统 SaaS API文档',
      contact: {
        name: 'ZKPay Team',
        email: 'support@paymaster.com',
      },
      license: {
        name: 'MIT',
        url: 'https://opensource.org/licenses/MIT',
      },
    },
    servers: [
      {
        url: 'http://localhost:3000/api/external',
        description: '本地开发环境',
      },
      {
        url: 'https://frontend.priswap.network/api/external',
        description: '生产环境',
      },
    ],
    components: {
      securitySchemes: {
        ApiKeyAuth: {
          type: 'apiKey',
          in: 'header',
          name: 'X-Paymaster-ApiKey',
        },
        SignatureAuth: {
          type: 'apiKey',
          in: 'header',
          name: 'X-Paymaster-Signature',
        },
      },
      schemas: {
        ErrorResponse: {
          type: 'object',
          properties: {
            success: {
              type: 'boolean',
              example: false
            },
            errorCode: {
              type: 'integer',
              description: '错误代码',
              example: 10001
            },
            message: {
              type: 'string',
              description: '错误信息',
              example: '参数错误'
            },
            timestamp: {
              type: 'integer',
              description: '时间戳',
              example: 1703123456789
            }
          }
        },
        SuccessResponse: {
          type: 'object',
          properties: {
            success: {
              type: 'boolean',
              example: true
            },
            data: {
              type: 'object',
              description: '响应数据'
            },
            message: {
              type: 'string',
              description: '操作结果说明',
              example: '操作成功'
            },
            timestamp: {
              type: 'integer',
              description: '时间戳',
              example: 1703123456789
            }
          }
        },
        WebhookDepositEvent: {
          type: 'object',
          description: '充值事件Webhook数据',
          properties: {
            eventType: {
              type: 'string',
              enum: ['deposit'],
              example: 'deposit'
            },
            timestamp: {
              type: 'string',
              format: 'date-time',
              example: '2024-12-20T10:15:00.000Z'
            },
            data: {
              type: 'object',
              properties: {
                uid: {
                  type: 'string',
                  example: 'e2etestuser001'
                },
                txHash: {
                  type: 'string',
                  example: '0xabc123def456ghi789jkl012mno345pqr678stu901vwx234yzab567cdef890'
                },
                tokenSymbol: {
                  type: 'string',
                  example: 'BNB'
                },
                chainId: {
                  type: 'string',
                  example: '97'
                },
                amount: {
                  type: 'string',
                  description: '金额，统一18位小数wei值',
                  example: '50000000000000000'
                },
                fromAddress: {
                  type: 'string',
                  example: '0x9876543210987654321098765432109876543210'
                },
                userWalletAddress: {
                  type: 'string',
                  example: '0x1234567890123456789012345678901234567890'
                },
                confirmations: {
                  type: 'integer',
                  example: 12
                },
                confirmedAt: {
                  type: 'string',
                  format: 'date-time',
                  example: '2024-12-20T10:14:00.000Z'
                }
              }
            }
          }
        },
        WebhookOrderPaymentEvent: {
          type: 'object',
          description: '订单支付事件Webhook数据',
          properties: {
            eventType: {
              type: 'string',
              enum: ['order_payment'],
              example: 'order_payment'
            },
            timestamp: {
              type: 'string',
              format: 'date-time',
              example: '2024-12-20T10:15:00.000Z'
            },
            data: {
              type: 'object',
              properties: {
                orderNo: {
                  type: 'string',
                  example: 'e2e_order_1757006870321'
                },
                orderDetails: {
                  type: 'object',
                  properties: {
                    title: {
                      type: 'string',
                      example: 'E2E测试商品'
                    },
                    productName: {
                      type: 'string',
                      example: 'E2E测试商品'
                    },
                    quantity: {
                      type: 'integer',
                      example: 1
                    },
                    price: {
                      type: 'string',
                      example: '0.05'
                    }
                  }
                },
                expectedAmount: {
                  type: 'string',
                  description: '订单要求金额（wei值）',
                  example: '50000000000000000'
                },
                actualAmount: {
                  type: 'string',
                  description: '实际支付金额（wei值）',
                  example: '50000000000000000'
                },
                uid: {
                  type: 'string',
                  example: 'e2etestuser001'
                },
                txHash: {
                  type: 'string',
                  example: '0xabc123def456ghi789jkl012mno345pqr678stu901vwx234yzab567cdef890'
                },
                tokenSymbol: {
                  type: 'string',
                  example: 'BNB'
                },
                chainId: {
                  type: 'string',
                  example: '97'
                },
                fromAddress: {
                  type: 'string',
                  example: '0x9876543210987654321098765432109876543210'
                },
                userWalletAddress: {
                  type: 'string',
                  example: '0x1234567890123456789012345678901234567890'
                },
                confirmations: {
                  type: 'integer',
                  example: 12
                },
                confirmedAt: {
                  type: 'string',
                  format: 'date-time',
                  example: '2024-12-20T10:14:00.000Z'
                }
              }
            }
          }
        }
      }
    },
    security: [
      {
        ApiKeyAuth: [],
        SignatureAuth: [],
      },
    ],
  },
  apis: [
    __dirname + '/routes/*.js',
    __dirname + '/controllers/*.js'
  ], // Swagger注释的文件路径
};

console.log('Swagger扫描路径:', swaggerOptions.apis);
console.log('当前目录:', __dirname);
const specs = swaggerJsdoc(swaggerOptions);
console.log('Swagger规范生成结果:', Object.keys(specs));
console.log('发现的路径数量:', Object.keys((specs as any).paths || {}).length);

// Swagger JSON端点
app.get('/api/docs/swagger.json', (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.send(specs);
});

// Swagger UI
app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(specs, {
  customCss: '.swagger-ui .topbar { display: none }',
  customSiteTitle: 'Paymaster SaaS API文档',
  swaggerOptions: {
    url: '/api/docs/swagger.json',
  },
}));

// ==================== 路由配置 ====================

// API路由
app.use('/api/external', routes);

// 根路径重定向到文档
app.get('/', (req, res) => {
  res.redirect('/api/docs');
});

// ==================== 错误处理 ====================

// 404处理
app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    message: '接口不存在',
    timestamp: Date.now(),
  });
});

// 全局错误处理
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  serverLogger.error('未处理的错误:', err);

  // CORS错误
  if (err.message === 'CORS policy violation') {
    return res.status(403).json({
      success: false,
      message: 'CORS策略违规',
      timestamp: Date.now(),
    });
  }

  // 请求体过大错误
  if (err.type === 'entity.too.large') {
    return res.status(413).json({
      success: false,
      message: '请求体过大',
      timestamp: Date.now(),
    });
  }

  // JSON解析错误
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      success: false,
      message: 'JSON格式错误',
      timestamp: Date.now(),
    });
  }

  // 默认错误响应
  res.status(500).json({
    success: false,
    message: config.nodeEnv === 'development' ? err.message : '服务器内部错误',
    timestamp: Date.now(),
  });
});

// ==================== 服务器启动 ====================

async function startServer() {
  try {
    // 加载系统RSA密钥
    CryptoUtils.loadSystemKeys(
      config.crypto.systemPrivateKeyPath,
      config.crypto.systemPublicKeyPath
    );

    // 初始化数据库
    await initializeDatabase();
    serverLogger.info('数据库初始化完成');

    // 初始化区块链监听器
    let blockchainMonitor: any = null;
    if (process.env.ENABLE_BLOCKCHAIN_MONITOR !== 'false') {
      try {
        const { BlockchainMonitorService } = await import('./services/blockchain-monitor');
        blockchainMonitor = new BlockchainMonitorService();
        await blockchainMonitor.initialize();
        serverLogger.info('区块链监听器启动成功');
      } catch (error) {
        serverLogger.warn('区块链监听器启动失败，继续启动HTTP服务:', error);
      }
    }

    // 启动HTTP服务器
    const server = app.listen(config.port, config.host, () => {
      serverLogger.info(`🚀 Paymaster SaaS API服务器启动成功`);
      serverLogger.info(`📍 服务地址: http://${config.host}:${config.port}`);
      serverLogger.info(`📖 API文档: http://${config.host}:${config.port}/api/docs`);
      serverLogger.info(`🌍 环境: ${config.nodeEnv}`);
      serverLogger.info(`📊 日志级别: ${config.logLevel}`);
    });

    // 优雅关闭处理
    const gracefulShutdown = (signal: string) => {
      serverLogger.info(`收到 ${signal} 信号，开始优雅关闭服务器...`);
      
      server.close(async (err) => {
        if (err) {
          serverLogger.error('关闭HTTP服务器时出错:', err);
          process.exit(1);
        }

        try {
          // 关闭区块链监听器
          if (blockchainMonitor) {
            await blockchainMonitor.shutdown();
            serverLogger.info('区块链监听器已关闭');
          }

          // 关闭数据库连接
          const { sequelize } = await import('./models');
          await sequelize.close();
          serverLogger.info('数据库连接已关闭');

          serverLogger.info('服务器已优雅关闭');
          process.exit(0);
        } catch (error) {
          serverLogger.error('优雅关闭过程中出错:', error);
          process.exit(1);
        }
      });

      // 强制关闭超时
      setTimeout(() => {
        serverLogger.error('强制关闭服务器');
        process.exit(1);
      }, 10000);
    };

    // 监听关闭信号
    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));

    // 监听未捕获的异常
    process.on('uncaughtException', (error) => {
      serverLogger.error('未捕获的异常:', error);
      process.exit(1);
    });

    process.on('unhandledRejection', (reason, promise) => {
      serverLogger.error('未处理的Promise拒绝:', reason, 'at:', promise);
      process.exit(1);
    });

  } catch (error) {
    serverLogger.error('服务器启动失败:', error);
    process.exit(1);
  }
}

// 启动服务器
if (require.main === module) {
  startServer();
}

export default app;

