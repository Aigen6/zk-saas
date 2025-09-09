/**
 * 请求参数验证中间件
 * 使用Joi进行参数验证
 */
import { Request, Response, NextFunction } from 'express';
import Joi from 'joi';
import { ErrorCode, WEBHOOK_EVENTS } from '../types';
import { createLogger } from '../utils/logger';

const logger = createLogger('ValidationMiddleware');

/**
 * 通用验证中间件
 */
export function validate(schema: Joi.ObjectSchema) {
  return (req: Request, res: Response, next: NextFunction) => {
    const { error, value } = schema.validate({
      body: req.body,
      query: req.query,
      params: req.params,
    }, { 
      abortEarly: false,
      stripUnknown: true
    });

    if (error) {
      const errorMessages = error.details.map(detail => detail.message);
      logger.warn('参数验证失败:', errorMessages);
      
      return res.status(400).json({
        success: false,
        errorCode: ErrorCode.INVALID_PARAMS,
        message: '请求参数错误',
        details: errorMessages,
        timestamp: Date.now(),
      });
    }

    // 将验证后的值替换原始值
    req.body = value.body || req.body;
    req.query = value.query || req.query;
    req.params = value.params || req.params;

    next();
  };
}

// 常用验证规则
export const commonValidation = {
  uid: Joi.string().alphanum().min(1).max(100).required().messages({
    'string.alphanum': 'UID只能包含字母和数字',
    'string.min': 'UID长度不能少于1个字符',
    'string.max': 'UID长度不能超过100个字符',
    'any.required': 'UID是必填参数'
  }),

  chainId: Joi.string().valid('0', '60', '97', '195', '714').required().messages({
    'any.only': 'chainId必须是支持的区块链网络ID',
    'any.required': 'chainId是必填参数'
  }),

  tokenId: Joi.string().valid('0x01', '0x02', '0x03', '0x04', '65535').required().messages({
    'any.only': 'tokenId必须是支持的通证类型',
    'any.required': 'tokenId是必填参数'
  }),

  amount: Joi.string().pattern(/^\d+$/).required().messages({
    'string.pattern.base': 'amount必须是正整数字符串',
    'any.required': 'amount是必填参数'
  }),

  address: Joi.string().min(10).max(100).required().messages({
    'string.min': '地址长度不能少于10个字符',
    'string.max': '地址长度不能超过100个字符',
    'any.required': '地址是必填参数'
  }),

  orderNo: Joi.string().pattern(/^[a-zA-Z0-9_]+$/).min(1).max(100).required().messages({
    'string.pattern.base': '订单号只能包含字母、数字和下划线',
    'string.min': '订单号长度不能少于1个字符',
    'string.max': '订单号长度不能超过100个字符',
    'any.required': '订单号是必填参数'
  }),

  orderId: Joi.string().min(1).max(100).required().messages({
    'string.min': '订单ID长度不能少于1个字符',
    'string.max': '订单ID长度不能超过100个字符',
    'any.required': '订单ID是必填参数'
  }),

  pagination: {
    page: Joi.number().integer().min(1).default(1),
    pageSize: Joi.number().integer().min(1).max(100).default(20)
  }
};

// 生成充值地址验证
export const generateAddressValidation = Joi.object({
  body: Joi.object({
    uid: commonValidation.uid,
    chainId: commonValidation.chainId
  })
});

// 提现申请验证
export const withdrawalRequestValidation = Joi.object({
  body: Joi.object({
    uid: commonValidation.uid,
    targetAddress: commonValidation.address,
    amount: commonValidation.amount,
    chainId: commonValidation.chainId,
    tokenId: commonValidation.tokenId,
    orderNo: commonValidation.orderNo,
    remark: Joi.string().max(500).optional()
  })
});

// 创建支付订单验证
export const createOrderValidation = Joi.object({
  body: Joi.object({
    orderId: commonValidation.orderId,
    uid: commonValidation.uid,
    orderDetails: Joi.object({
      title: Joi.string().max(200).required(),
      description: Joi.string().max(1000).optional(),
      productId: Joi.string().max(100).optional(),
      productName: Joi.string().max(200).optional(),
      quantity: Joi.number().integer().min(1).optional(),
      unitPrice: Joi.string().pattern(/^\d+$/).optional()
    }).required(),
    requestAmount: commonValidation.amount,
    tokenId: commonValidation.tokenId,
    supportedChains: Joi.array().items(commonValidation.chainId).min(1).required(),
    timeoutMinutes: Joi.number().integer().min(1).max(1440).required(),
    remark: Joi.string().max(500).optional()
  })
});

// 查询订单状态验证
export const orderStatusValidation = Joi.object({
  params: Joi.object({
    orderId: commonValidation.orderId
  })
});

// 查询提现状态验证
export const withdrawalStatusValidation = Joi.object({
  params: Joi.object({
    uid: commonValidation.uid,
    id: Joi.string().uuid().required()
  })
});

// 查询地址池验证
export const addressPoolValidation = Joi.object({
  params: Joi.object({
    chainId: commonValidation.chainId
  })
});

// 上传公钥验证
export const uploadPublicKeyValidation = Joi.object({
  body: Joi.object({
    publicKey: Joi.string().required().messages({
      'any.required': '公钥是必填参数'
    }),
    keyName: Joi.string().max(100).optional()
  })
});

// Webhook配置验证
export const webhookConfigValidation = Joi.object({
  body: Joi.object({
    webhookUrl: Joi.string().uri({ scheme: ['https'] }).required().messages({
      'string.uri': 'webhook地址必须是有效的HTTPS URL',
      'any.required': 'webhook地址是必填参数'
    }),
    events: Joi.array().items(
      Joi.string().valid(...Object.values(WEBHOOK_EVENTS))
    ).min(1).required().messages({
      'array.min': '至少需要选择一个事件类型',
      'any.required': '事件类型是必填参数'
    }),
    retryCount: Joi.number().integer().min(0).max(10).default(3),
    timeout: Joi.number().integer().min(5000).max(120000).default(30000)
  })
});

// 自动归集配置验证
export const autoCollectionConfigValidation = Joi.object({
  body: Joi.object({
    enabled: Joi.boolean().required(),
    targetAddress: commonValidation.address,
    strategies: Joi.array().items(
      Joi.object({
        tokenId: commonValidation.tokenId,
        chainId: commonValidation.chainId,
        amountThreshold: Joi.string().pattern(/^\d+$/).optional(),
        timeThreshold: Joi.number().integer().min(1).max(168).optional(), // 最大7天
        minAmount: Joi.string().pattern(/^\d+$/).optional(),
        maxAmount: Joi.string().pattern(/^\d+$/).optional(),
        batchSize: Joi.string().pattern(/^\d+$/).optional(),
        priority: Joi.number().integer().min(1).max(100).default(100),
        enabled: Joi.boolean().default(true)
      })
    ).required()
  })
});

// 查询记录验证（通用）
export const recordQueryValidation = Joi.object({
  query: Joi.object({
    uid: Joi.string().alphanum().max(100).optional(),
    tokenId: Joi.string().valid('0x01', '0x02', '0x03', '0x04', '65535').optional(),
    chainId: Joi.string().valid('0', '60', '97', '195').optional(),
    status: Joi.alternatives().try(
      Joi.string().valid('pending', 'confirmed', 'failed'), // 充值状态
      Joi.number().integer().valid(0, 1, 2, 3) // 提现状态
    ).optional(),
    orderNo: Joi.string().max(100).optional(),
    startTime: Joi.date().iso().optional(),
    endTime: Joi.date().iso().optional(),
    page: commonValidation.pagination.page,
    pageSize: commonValidation.pagination.pageSize
  })
});

