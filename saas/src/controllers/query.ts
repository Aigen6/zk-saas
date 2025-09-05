/**
 * 查询类接口控制器
 * 包括订单状态查询、提现状态查询、记录查询等
 */
import { Request, Response } from 'express';
import { Op } from 'sequelize';
import { UserWallet, WithdrawalRecord, PaymentOrder, DepositRecord, AutoCollectionConfig, CollectionRecord } from '../models';
import { ChainHelpers } from '../utils/chain-helpers';
import { createLogger } from '../utils/logger';
import { 
  ErrorCode, 
  ApiResponse, 
  ChainId, 
  TokenId, 
  PaginationResult,
  WithdrawalStatus,
  OrderStatus,
  DepositStatus,
  CollectionStatus 
} from '../types';
import { DataTransformService, SpecializedTransforms } from '../utils/data-transform';

const logger = createLogger('QueryController');

export class QueryController {
  /**
   * 3.1 查询企业地址池
   */
  static async getAddressPools(req: Request, res: Response) {
    try {
      const { chainId } = req.params;
      const enterprise = req.enterprise!;

      // 查询用户钱包统计
      const walletStats = await UserWallet.findAndCountAll({
        where: {
          enterpriseId: enterprise.id,
          chainId,
        }
      });

      const activeWallets = await UserWallet.count({
        where: {
          enterpriseId: enterprise.id,
          chainId,
          balance: {
            [Op.gt]: '0'
          }
        }
      });

      // 模拟地址池数据
      const mockPoolAddresses = ChainHelpers.generateMockPoolAddresses(chainId as ChainId);

      res.json({
        success: true,
        data: {
          chainId,
          chainName: ChainHelpers.getChainName(chainId as ChainId),
          addressType: ChainHelpers.getAddressType(chainId as ChainId),
          userWallets: {
            description: '用户专属钱包地址，每个UID对应一个地址',
            usage: 'user_deposit',
            totalAddresses: walletStats.count,
            activeAddresses: activeWallets,
            lastGeneratedAt: new Date().toISOString(),
            autoCollectionEnabled: true
          },
          depositPool: {
            poolAddress: mockPoolAddresses.depositPool,
            description: '收款池地址，用于归集所有用户钱包资产',
            usage: 'collection_target',
            totalCollected: '150000000000',
            lastCollectionAt: new Date(Date.now() - 3600000).toISOString()
          },
          withdrawalPool: {
            poolAddress: mockPoolAddresses.withdrawalPool,
            description: '提现池地址，用于企业资金中转',
            usage: 'withdrawal',
            balance: {
              '0x01': '50000000000',
              '0x02': '25000000000',
              '0x03': '1000000000000000000'
            },
            lastUpdatedAt: new Date().toISOString()
          },
          supportedTokens: ChainHelpers.getSupportedTokens(chainId as ChainId),
          createdAt: enterprise.createdAt.toISOString(),
          status: 'active'
        },
        message: '查询成功',
        timestamp: Date.now(),
      } as ApiResponse);
    } catch (error) {
      logger.error('查询地址池失败:', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: '服务器内部错误',
        timestamp: Date.now(),
      } as ApiResponse);
    }
  }

  /**
   * 3.2 查询订单状态
   */
  static async getOrderStatus(req: Request, res: Response) {
    try {
      const { orderId } = req.params;
      const enterprise = req.enterprise!;

      const order = await PaymentOrder.findOne({
        where: {
          orderId,
          enterpriseId: enterprise.id,
        }
      });

      if (!order) {
        return res.status(404).json({
          success: false,
          errorCode: ErrorCode.WITHDRAWAL_NOT_FOUND,
          message: '指定的订单不存在',
          timestamp: Date.now(),
        } as ApiResponse);
      }

      // 获取用户钱包信息（如果是待支付状态）
      let userWallets: any[] = [];
      if (order.status === OrderStatus.PENDING) {
        userWallets = await UserWallet.findAll({
          where: {
            uid: order.uid,
            enterpriseId: enterprise.id,
            chainId: order.supportedChains,
            status: 'active'
          }
        });
      }

      // 使用统一的数据转换服务
      const responseData = SpecializedTransforms.transformPaymentOrder(order, userWallets);
      
      // 如果已过期，添加过期时间
      if (order.status === OrderStatus.EXPIRED && order.expiresAt) {
        responseData.expiredAt = DataTransformService.transformDateToISO(order.expiresAt);
      }

      res.json({
        success: true,
        data: responseData,
        message: '订单查询成功',
        timestamp: Date.now(),
      } as ApiResponse);
    } catch (error) {
      logger.error('查询订单状态失败:', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: '服务器内部错误',
        timestamp: Date.now(),
      } as ApiResponse);
    }
  }

  /**
   * 3.3 查询提现申请状态
   */
  static async getWithdrawalStatus(req: Request, res: Response) {
    try {
      const { uid, id } = req.params;
      const enterprise = req.enterprise!;

      const withdrawal = await WithdrawalRecord.findOne({
        where: {
          id,
          uid,
          enterpriseId: enterprise.id,
        }
      });

      if (!withdrawal) {
        return res.status(404).json({
          success: false,
          errorCode: ErrorCode.WITHDRAWAL_NOT_FOUND,
          message: '提现申请不存在',
          timestamp: Date.now(),
        } as ApiResponse);
      }

      // 使用统一的数据转换服务
      const transformedData = SpecializedTransforms.transformWithdrawalRecord(withdrawal);

      res.json(DataTransformService.buildApiResponse(
        {
          status: transformedData.status,
          statusText: transformedData.statusText,
          errorMessage: transformedData.errorMessage || null
        },
        '查询成功'
      ));
    } catch (error) {
      logger.error('查询提现状态失败:', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: '服务器内部错误',
        timestamp: Date.now(),
      } as ApiResponse);
    }
  }

  /**
   * 3.4 查询充值记录
   */
  static async getDepositRecords(req: Request, res: Response) {
    try {
      const enterprise = req.enterprise!;
      const { uid, tokenId, chainId, status, startTime, endTime, page = 1, pageSize = 20 } = req.query;

      const whereClause: any = {
        enterpriseId: enterprise.id,
      };

      // 添加筛选条件
      if (uid) whereClause.uid = uid;
      if (tokenId) whereClause.tokenId = tokenId;
      if (chainId) whereClause.chainId = chainId;
      if (status) whereClause.status = status;

      if (startTime || endTime) {
        whereClause.createdAt = {};
        if (startTime) whereClause.createdAt[Op.gte] = new Date(startTime as string);
        if (endTime) whereClause.createdAt[Op.lte] = new Date(endTime as string);
      }

      const { count, rows } = await DepositRecord.findAndCountAll({
        where: whereClause,
        limit: Number(pageSize),
        offset: (Number(page) - 1) * Number(pageSize),
        order: [['createdAt', 'DESC']],
      });

      // 使用统一的数据转换服务
      const result = DataTransformService.buildPaginationResponse(
        rows,
        SpecializedTransforms.transformDepositRecord,
        {
          page: Number(page),
          pageSize: Number(pageSize),
          total: count
        }
      );

      res.json({
        success: true,
        data: result,
        message: '查询成功',
        timestamp: Date.now(),
      } as ApiResponse);
    } catch (error) {
      logger.error('查询充值记录失败:', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: '服务器内部错误',
        timestamp: Date.now(),
      } as ApiResponse);
    }
  }

  /**
   * 3.5 查询提现记录
   */
  static async getWithdrawalRecords(req: Request, res: Response) {
    try {
      const enterprise = req.enterprise!;
      const { uid, tokenId, chainId, status, orderNo, startTime, endTime, page = 1, pageSize = 20 } = req.query;

      const whereClause: any = {
        enterpriseId: enterprise.id,
      };

      // 添加筛选条件
      if (uid) whereClause.uid = uid;
      if (tokenId) whereClause.tokenId = tokenId;
      if (chainId) whereClause.chainId = chainId;
      if (status !== undefined) whereClause.status = Number(status);
      if (orderNo) whereClause.orderNo = orderNo;

      if (startTime || endTime) {
        whereClause.createdAt = {};
        if (startTime) whereClause.createdAt[Op.gte] = new Date(startTime as string);
        if (endTime) whereClause.createdAt[Op.lte] = new Date(endTime as string);
      }

      const { count, rows } = await WithdrawalRecord.findAndCountAll({
        where: whereClause,
        limit: Number(pageSize),
        offset: (Number(page) - 1) * Number(pageSize),
        order: [['createdAt', 'DESC']],
      });

      // 使用统一的数据转换服务
      const result = DataTransformService.buildPaginationResponse(
        rows,
        SpecializedTransforms.transformWithdrawalRecord,
        {
          page: Number(page),
          pageSize: Number(pageSize),
          total: count
        }
      );

      res.json({
        success: true,
        data: result,
        message: '查询成功',
        timestamp: Date.now(),
      } as ApiResponse);
    } catch (error) {
      logger.error('查询提现记录失败:', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: '服务器内部错误',
        timestamp: Date.now(),
      } as ApiResponse);
    }
  }

  /**
   * 3.7 查询归集记录
   */
  static async getCollectionRecords(req: Request, res: Response) {
    try {
      const enterprise = req.enterprise!;
      const { tokenId, chainId, status, startTime, endTime, page = 1, pageSize = 20 } = req.query;

      // 构建查询条件
      const where: any = {
        enterpriseId: enterprise.id
      };

      if (tokenId) {
        where.tokenId = tokenId;
      }

      if (chainId) {
        where.chainId = chainId;
      }

      if (status) {
        where.status = status;
      }

      // 时间范围过滤
      if (startTime || endTime) {
        where.executedAt = {};
        if (startTime) {
          where.executedAt[Op.gte] = new Date(startTime as string);
        }
        if (endTime) {
          where.executedAt[Op.lte] = new Date(endTime as string);
        }
      }

      // 分页参数
      const pageNum = Math.max(1, Number(page));
      const pageSizeNum = Math.min(100, Math.max(1, Number(pageSize)));
      const offset = (pageNum - 1) * pageSizeNum;

      // 查询归集记录
      const { rows: records, count: total } = await CollectionRecord.findAndCountAll({
        where,
        order: [['executedAt', 'DESC']],
        limit: pageSizeNum,
        offset,
        attributes: [
          'id',
          'strategyId', 
          'tokenId',
          'tokenSymbol',
          'chainId',
          'fromAddress',
          'toAddress',
          'amount',
          'fee',
          'txHash',
          'status',
          'triggerReason',
          'gasUsed',
          'gasPrice',
          'blockHeight',
          'executedAt',
          'confirmedAt',
          'errorMessage'
        ]
      });

      // 使用统一的数据转换服务
      const result = DataTransformService.buildPaginationResponse(
        records,
        SpecializedTransforms.transformCollectionRecord,
        {
          page: pageNum,
          pageSize: pageSizeNum,
          total
        }
      );

      logger.info(`企业 ${enterprise.id} 查询归集记录成功`, {
        total,
        page: pageNum,
        filters: { tokenId, chainId, status, startTime, endTime }
      });

      res.json({
        success: true,
        data: result,
        message: '查询成功',
        timestamp: Date.now(),
      } as ApiResponse);
    } catch (error) {
      logger.error('查询归集记录失败:', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: '服务器内部错误',
        timestamp: Date.now(),
      } as ApiResponse);
    }
  }
}

