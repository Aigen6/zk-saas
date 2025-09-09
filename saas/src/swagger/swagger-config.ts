/**
 * Swagger配置文件
 * 定义API文档的基础配置和组件
 */
import swaggerJsdoc from 'swagger-jsdoc';

export const swaggerOptions: swaggerJsdoc.Options = {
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
        url: 'http://localhost:3000/api',
        description: '本地开发环境',
      },
      {
        url: 'https://payment.zkpay.network/api',
        description: '生产环境',
      },
    ],
    components: {
      securitySchemes: {
        ApiKeyAuth: {
          type: 'apiKey',
          in: 'header',
          name: 'X-Paymaster-ApiKey',
          description: 'API密钥认证',
        },
        SignatureAuth: {
          type: 'apiKey',
          in: 'header',
          name: 'X-Paymaster-Signature',
          description: 'RSA数字签名认证',
        },
        AdminAuth: {
          type: 'apiKey',
          in: 'header',
          name: 'X-Admin-Token',
          description: '管理员Token认证',
        },
      },
      schemas: {
        // 基础响应结构
        ApiResponse: {
          type: 'object',
          properties: {
            success: {
              type: 'boolean',
              description: '请求是否成功',
            },
            data: {
              type: 'object',
              description: '响应数据',
            },
            message: {
              type: 'string',
              description: '响应消息',
            },
            timestamp: {
              type: 'integer',
              description: '响应时间戳（毫秒）',
            },
          },
          required: ['success', 'message', 'timestamp'],
        },
        
        // 错误响应结构
        ErrorResponse: {
          type: 'object',
          properties: {
            success: {
              type: 'boolean',
              example: false,
            },
            errorCode: {
              type: 'integer',
              description: '错误码',
            },
            message: {
              type: 'string',
              description: '错误消息',
            },
            timestamp: {
              type: 'integer',
              description: '响应时间戳（毫秒）',
            },
          },
          required: ['success', 'message', 'timestamp'],
        },

        // 分页信息
        Pagination: {
          type: 'object',
          properties: {
            page: {
              type: 'integer',
              description: '当前页码',
              example: 1,
            },
            pageSize: {
              type: 'integer',
              description: '每页数量',
              example: 20,
            },
            total: {
              type: 'integer',
              description: '总记录数',
              example: 150,
            },
            totalPages: {
              type: 'integer',
              description: '总页数',
              example: 8,
            },
          },
        },

        // 充值地址生成请求
        GenerateAddressRequest: {
          type: 'object',
          required: ['uid', 'chainId'],
          properties: {
            uid: {
              type: 'string',
              description: '用户唯一标识符，只能包含字母和数字',
              maxLength: 100,
              pattern: '^[a-zA-Z0-9]+$',
              example: 'e2etestuser001',
            },
            chainId: {
              type: 'string',
              description: '区块链网络ID（SLIP44标准）',
              enum: ['97', '714', '60', '195', '1'],
              example: '97',
            },
          },
        },

        // 充值地址生成响应
        GenerateAddressResponse: {
          allOf: [
            { $ref: '#/components/schemas/ApiResponse' },
            {
              type: 'object',
              properties: {
                data: {
                  type: 'object',
                  properties: {
                    depositAddress: {
                      type: 'string',
                      description: '生成的充值地址',
                      example: '0xE148b14a5F6f432fe0F0fB3C28905180B20eeC54',
                    },
                    validTime: {
                      type: 'string',
                      nullable: true,
                      description: '地址有效期（当前版本为null，表示无到期限制）',
                    },
                    addressId: {
                      type: 'integer',
                      description: '地址记录ID',
                      example: 12345,
                    },
                    chainId: {
                      type: 'string',
                      description: '区块链网络ID',
                      example: '97',
                    },
                    supportedTokens: {
                      type: 'array',
                      description: '该地址支持的通证列表',
                      items: {
                        $ref: '#/components/schemas/SupportedToken',
                      },
                    },
                  },
                },
              },
            },
          ],
        },

        // 支持的通证
        SupportedToken: {
          type: 'object',
          properties: {
            tokenId: {
              type: 'string',
              description: '通证ID',
              example: '0x01',
            },
            tokenSymbol: {
              type: 'string',
              description: '通证符号',
              example: 'BNB',
            },
            contractAddress: {
              type: 'string',
              description: '合约地址',
              example: '0x0000000000000000000000000000000000000000',
            },
          },
        },

        // 提现申请请求
        WithdrawalRequest: {
          type: 'object',
          required: ['uid', 'targetAddress', 'amount', 'chainId', 'tokenId', 'orderId'],
          properties: {
            uid: {
              type: 'string',
              description: '用户唯一标识符，只能包含字母和数字',
              maxLength: 100,
              pattern: '^[a-zA-Z0-9]+$',
              example: 'withdrawaluser001',
            },
            targetAddress: {
              type: 'string',
              description: '用户提现目标地址',
              example: '0x742d35Cc6634C0532925a3b8D000000000000001',
            },
            amount: {
              type: 'string',
              description: '提现金额（18位小数精度）',
              example: '50000000000000000',
            },
            chainId: {
              type: 'string',
              description: '目标区块链网络ID',
              enum: ['97', '714', '60', '195', '1'],
              example: '97',
            },
            tokenId: {
              type: 'string',
              description: '通证标识符',
              enum: ['0x01', '0x02', '0x03', '0x04'],
              example: '0x01',
            },
            orderId: {
              type: 'string',
              description: 'B端用户提现订单号',
              maxLength: 100,
              pattern: '^[a-zA-Z0-9]+$',
              example: 'ORDER1757184370806',
            },
            remark: {
              type: 'string',
              description: '提现备注信息',
              maxLength: 500,
              example: '用户提现申请',
            },
          },
        },

        // 提现申请响应
        WithdrawalResponse: {
          allOf: [
            { $ref: '#/components/schemas/ApiResponse' },
            {
              type: 'object',
              properties: {
                data: {
                  type: 'object',
                  properties: {
                    withdrawalId: {
                      type: 'string',
                      description: '提现申请唯一ID（UUIDv7格式）',
                      example: '01HJQM7K8P9Q2R3S4T5U6V7W8X',
                    },
                    estimateAmount: {
                      type: 'string',
                      description: '预估到账金额（扣除手续费后的最小单位）',
                      example: '48750000000000000',
                    },
                  },
                },
              },
            },
          ],
        },

        // 支付订单创建请求
        CreateOrderRequest: {
          type: 'object',
          required: ['orderId', 'uid', 'orderDetails', 'requestAmount', 'tokenId', 'supportedChains', 'timeoutMinutes'],
          properties: {
            orderId: {
              type: 'string',
              description: '企业订单ID',
              maxLength: 100,
              example: 'e2e_order_1757006870321',
            },
            uid: {
              type: 'string',
              description: '用户唯一标识符',
              maxLength: 100,
              pattern: '^[a-zA-Z0-9]+$',
              example: 'e2etestuser001',
            },
            orderDetails: {
              $ref: '#/components/schemas/OrderDetails',
            },
            requestAmount: {
              type: 'string',
              description: '请求支付金额（18位小数精度）',
              example: '50000000000000000',
            },
            tokenId: {
              type: 'string',
              description: '支付通证类型',
              enum: ['0x01', '0x02', '0x03', '0x04'],
              example: '0x01',
            },
            supportedChains: {
              type: 'array',
              description: '支持的区块链网络ID数组',
              items: {
                type: 'string',
                enum: ['97', '714', '60', '195', '1'],
              },
              example: ['97'],
            },
            timeoutMinutes: {
              type: 'integer',
              description: '订单超时时间（分钟）',
              minimum: 1,
              maximum: 1440,
              example: 30,
            },
            remark: {
              type: 'string',
              description: '订单备注信息',
              maxLength: 500,
            },
          },
        },

        // 订单详情
        OrderDetails: {
          type: 'object',
          required: ['title'],
          properties: {
            title: {
              type: 'string',
              description: '订单标题',
              maxLength: 200,
              example: 'E2E测试商品',
            },
            description: {
              type: 'string',
              description: '订单描述',
              maxLength: 1000,
              example: '用于E2E测试的订单',
            },
            productId: {
              type: 'string',
              description: '商品ID',
              maxLength: 100,
            },
            productName: {
              type: 'string',
              description: '商品名称',
              maxLength: 200,
              example: 'E2E测试商品',
            },
            quantity: {
              type: 'integer',
              description: '商品数量',
              minimum: 1,
              example: 1,
            },
            unitPrice: {
              type: 'string',
              description: '单价（最小单位）',
            },
          },
        },

        // 企业注册请求
        EnterpriseRegisterRequest: {
          type: 'object',
          required: ['name', 'contactEmail'],
          properties: {
            name: {
              type: 'string',
              description: '企业名称',
              maxLength: 200,
              example: '示例科技有限公司',
            },
            contactEmail: {
              type: 'string',
              format: 'email',
              description: '联系邮箱',
              example: 'admin@example.com',
            },
            contactPhone: {
              type: 'string',
              description: '联系电话',
              example: '+86-138-0000-0000',
            },
            businessLicense: {
              type: 'string',
              description: '营业执照号码或企业注册号',
              example: '91310000123456789X',
            },
            description: {
              type: 'string',
              description: '企业描述',
              maxLength: 1000,
              example: '专注于区块链支付解决方案的技术公司',
            },
            supportedChains: {
              type: 'array',
              description: '支持的区块链网络',
              items: {
                type: 'string',
                enum: ['60', '714', '195'],
              },
              example: ['60', '714', '195'],
            },
            webhookUrl: {
              type: 'string',
              format: 'uri',
              description: 'Webhook通知地址',
              example: 'https://api.example.com/webhook/paymaster',
            },
          },
        },
      },
    },
    tags: [
      {
        name: '企业管理',
        description: '企业注册和管理接口',
      },
      {
        name: '配置管理',
        description: '系统配置和参数设置接口',
      },
      {
        name: '业务接口',
        description: '核心业务功能接口',
      },
      {
        name: '查询接口',
        description: '数据查询和状态查询接口',
      },
      {
        name: '管理员接口',
        description: '管理员认证和管理功能接口',
      },
    ],
  },
  apis: [
    './src/controllers/*.ts',
    './src/routes/*.ts',
    './dist/controllers/*.js',
    './dist/routes/*.js',
  ],
};

export const generateSwaggerSpec = () => {
  return swaggerJsdoc(swaggerOptions);
};
