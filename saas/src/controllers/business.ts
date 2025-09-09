/**
 * 业务类接口控制器
 * 包括充值地址生成、提现申请、订单创建等核心业务功能
 */
import { Request, Response } from 'express';
import { UserWallet, WithdrawalRecord, PaymentOrder, DepositRecord } from '../models/index';
import { TransferScheduler } from '../services/transfer-scheduler';
import { walletGenerationService } from '../services/wallet-generation';
import { CryptoUtils } from '../utils/crypto';
import { IdGenerator } from '../utils/id-generator';
import { ChainHelpers } from '../utils/chain-helpers';
import { createLogger } from '../utils/logger';
import { ErrorCode, ApiResponse, ChainId, TokenId, WithdrawalStatus, OrderStatus } from '../types';
import { DataTransformService, SpecializedTransforms } from '../utils/data-transform';

const logger = createLogger('BusinessController');

export class BusinessController {
  /**
   * @swagger
   * /deposit/generate-address:
   *   post:
   *     tags:
   *       - 业务接口
   *     summary: 生成充值地址
   *     description: 为B端用户生成专属的隐私钱包地址。每个UID在每条链上对应唯一地址，保护用户隐私。
   *     security:
   *       - ApiKeyAuth: []
   *       - SignatureAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required:
   *               - uid
   *               - chainId
   *             properties:
   *               uid:
   *                 type: string
   *                 description: 用户唯一标识符，只能包含字母和数字，最长100字符
   *                 maxLength: 100
   *                 pattern: '^[a-zA-Z0-9]+$'
   *                 example: "e2etestuser001"
   *               chainId:
   *                 type: string
   *                 description: 区块链网络ID
   *                 enum: ["97", "714", "60", "195", "1"]
   *                 example: "97"
   *           example:
   *             uid: "e2etestuser001"
   *             chainId: "97"
   *     responses:
   *       200:
   *         description: 地址生成成功
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 success:
   *                   type: boolean
   *                   example: true
   *                 data:
   *                   type: object
   *                   properties:
   *                     depositAddress:
   *                       type: string
   *                       description: 生成的充值地址
   *                       example: "0x1234567890123456789012345678901234567890"
   *                     validTime:
   *                       type: string
   *                       nullable: true
   *                       description: 地址有效期（当前版本为null，表示无到期限制）
   *                     addressId:
   *                       type: integer
   *                       description: 地址记录ID
   *                       example: 12345
   *                     chainId:
   *                       type: string
   *                       description: 区块链网络ID
   *                       example: "97"
   *                     supportedTokens:
   *                       type: array
   *                       description: 该地址支持的通证列表
   *                       items:
   *                         type: object
   *                         properties:
   *                           tokenId:
   *                             type: string
   *                             example: "0x01"
   *                           tokenSymbol:
   *                             type: string
   *                             example: "BNB"
   *                           contractAddress:
   *                             type: string
   *                             example: "0x0000000000000000000000000000000000000000"
   *                 message:
   *                   type: string
   *                   example: "地址生成成功"
   *                 timestamp:
   *                   type: integer
   *                   example: 1703123456789
   *       400:
   *         description: 参数错误
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   * 
   * 2.1 生成充值地址
   */
  static async generateDepositAddress(req: Request, res: Response) {
    try {
      const { uid, chainId } = req.body;
      const enterprise = req.enterprise!;

      // 通过区块链服务生成真实的钱包地址（默认使用确定性地址）
      const generatedWallet = await walletGenerationService.generateWalletForUser({
        uid,
        enterpriseId: enterprise.id,
        chainId,
        deterministic: true
      });

      // 获取钱包记录
      const wallet = await UserWallet.findOne({
        where: {
          uid,
          enterpriseId: enterprise.id,
          chainId,
          status: 'active'
        }
      });

      if (!wallet) {
        throw new Error('钱包创建后未找到记录');
      }

      logger.info(`为用户 ${uid} 在链 ${chainId} 生成充值地址: ${generatedWallet.address}`);

      res.json({
        success: true,
        data: {
          depositAddress: generatedWallet.address,
          validTime: null,
          addressId: wallet.id.slice(-8),
          chainId,
          supportedTokens: ChainHelpers.getSupportedTokens(chainId as ChainId),
          isNewAddress: !!generatedWallet.txHash, // 有交易哈希说明是新创建的
          createdAt: generatedWallet.createdAt.toISOString()
        },
        message: generatedWallet.txHash ? '成功生成新的充值地址' : '返回已存在的充值地址',
        timestamp: Date.now(),
      } as ApiResponse);
    } catch (error) {
      logger.error('生成充值地址失败:', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: error instanceof Error ? error.message : '服务器内部错误',
        timestamp: Date.now(),
      } as ApiResponse);
    }
  }

  /**
   * @swagger
   * /deposit/predict-address:
   *   post:
   *     tags:
   *       - 业务接口
   *     summary: 预测确定性充值地址
   *     description: 预测用户在指定链上的确定性钱包地址，无需实际部署合约
   *     security:
   *       - ApiKeyAuth: []
   *       - SignatureAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required:
   *               - uid
   *               - chainId
   *             properties:
   *               uid:
   *                 type: string
   *                 description: 用户唯一标识符
   *                 example: "user123"
   *               chainId:
   *                 type: string
   *                 description: 区块链网络ID
   *                 example: "714"
   *     responses:
   *       200:
   *         description: 地址预测成功
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 success:
   *                   type: boolean
   *                   example: true
   *                 data:
   *                   type: object
   *                   properties:
   *                     predictedAddress:
   *                       type: string
   *                       description: 预测的确定性地址
   *                       example: "0x1234567890123456789012345678901234567890"
   *                     isDeployed:
   *                       type: boolean
   *                       description: 地址是否已部署
   *                       example: false
   *                     chainId:
   *                       type: string
   *                       example: "714"
   *                 message:
   *                   type: string
   *                   example: "地址预测成功"
   *                 timestamp:
   *                   type: number
   *                   example: 1703123456789
   */
  static async predictDepositAddress(req: Request, res: Response) {
    try {
      const { uid, chainId } = req.body;
      const enterprise = req.enterprise!;

      // 预测确定性钱包地址
      const prediction = await walletGenerationService.predictDeterministicWallet(
        uid,
        enterprise.id,
        chainId
      );

      res.json({
        success: true,
        data: {
          predictedAddress: prediction.address,
          isDeployed: prediction.isDeployed,
          chainId
        },
        message: '地址预测成功',
        timestamp: Date.now(),
      } as ApiResponse);

    } catch (error) {
      logger.error('预测充值地址失败:', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: error instanceof Error ? error.message : '服务器内部错误',
        timestamp: Date.now(),
      } as ApiResponse);
    }
  }

  /**
   * @swagger
   * /withdrawal/request:
   *   post:
   *     tags:
   *       - 业务接口
   *     summary: 提现申请
   *     description: 创建用户提现申请，企业需要先将资金转入提现池
   *     security:
   *       - ApiKeyAuth: []
   *       - SignatureAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required:
   *               - uid
   *               - targetAddress
   *               - amount
   *               - chainId
   *               - tokenId
   *               - orderNo
   *             properties:
   *               uid:
   *                 type: string
   *                 description: 用户唯一标识符，只能包含字母和数字，最长100字符
   *                 maxLength: 100
   *                 pattern: '^[a-zA-Z0-9]+$'
   *                 example: "e2etestuser001"
   *               targetAddress:
   *                 type: string
   *                 description: 用户提现目标地址，必须是有效的区块链地址
   *                 example: "0x742d35Cc6565C42c2b50f2F3B96F67a92D4dE0D7"
   *               amount:
   *                 type: string
   *                 description: 提现金额，必须为正整数字符串（18位小数精度）
   *                 pattern: '^[0-9]+$'
   *                 example: "30000000000000000"
   *               chainId:
   *                 type: string
   *                 description: 目标区块链网络ID
   *                 enum: ["97", "714", "60", "195", "1"]
   *                 example: "97"
   *               tokenId:
   *                 type: string
   *                 description: 通证标识符
   *                 enum: ["0x01", "0x02", "0x03", "0x04"]
   *                 example: "0x01"
   *               orderNo:
   *                 type: string
   *                 description: B端用户提现订单号，可包含字母、数字和下划线，最长100字符
   *                 maxLength: 100
   *                 pattern: '^[a-zA-Z0-9_]+$'
   *                 example: "wd_1757006870321_e2etestuser001"
   *               remark:
   *                 type: string
   *                 description: 提现备注信息，可选字段，最长500字符
   *                 maxLength: 500
   *                 example: "E2E测试提现申请"
   *           example:
   *             uid: "e2etestuser001"
   *             targetAddress: "0x742d35Cc6565C42c2b50f2F3B96F67a92D4dE0D7"
   *             amount: "30000000000000000"
   *             chainId: "97"
   *             tokenId: "0x01"
   *             orderNo: "wd_1757006870321_e2etestuser001"
   *             remark: "E2E测试提现申请"
   *     responses:
   *       200:
   *         description: 提现申请创建成功
   *         content:
   *           application/json:
   *             schema:
   *               allOf:
   *                 - $ref: '#/components/schemas/SuccessResponse'
   *                 - type: object
   *                   properties:
   *                     data:
   *                       type: object
   *                       properties:
   *                         withdrawalId:
   *                           type: string
   *                           description: 提现申请唯一ID（UUIDv7格式）
   *                           example: "01HJQM7K8P9Q2R3S4T5U6V7W8X"
   *                         estimateAmount:
   *                           type: string
   *                           description: 预估到账金额（扣除手续费后的最小单位）
   *                           example: "29000000000000000"
   *       400:
   *         description: 参数错误
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   *       401:
   *         description: API密钥无效
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   * 
   * 2.2 提现申请
   */
  static async createWithdrawalRequest(req: Request, res: Response) {
    try {
      const { uid, targetAddress, amount, chainId, tokenId, orderNo, remark } = req.body;
      const enterprise = req.enterprise!;

      // 验证地址格式
      if (!ChainHelpers.validateAddress(targetAddress, chainId as ChainId)) {
        return res.status(400).json({
          success: false,
          errorCode: ErrorCode.INVALID_ADDRESS_FORMAT,
          message: '目标地址格式不正确',
          timestamp: Date.now(),
        } as ApiResponse);
      }

      // 计算手续费（模拟）
      const fee = ChainHelpers.calculateWithdrawalFee(amount, tokenId as TokenId);
      const actualAmount = (BigInt(amount) - BigInt(fee)).toString();

      // 检查金额是否足够支付手续费
      if (BigInt(actualAmount) <= 0) {
        return res.status(400).json({
          success: false,
          errorCode: ErrorCode.INSUFFICIENT_AMOUNT,
          message: '提现金额不足以支付手续费',
          timestamp: Date.now(),
        } as ApiResponse);
      }

      // 创建提现记录
      const withdrawalId = IdGenerator.generateUUID(); // 修复：使用UUID而不是自定义格式
      const withdrawal = await WithdrawalRecord.create({
        id: withdrawalId,
        uid,
        enterpriseId: enterprise.id,
        tokenId,
        tokenSymbol: ChainHelpers.getTokenSymbol(tokenId as TokenId),
        chainId,
        targetAddress,
        amount,
        fee,
        actualAmount,
        orderNo,
        status: 0, // 待处理
        webhookSent: false,
        webhookRetryCount: 0,
        remark,
      });

      // 简化版：提现不需要额外的地址签名验证
      const requiresVerification = false;

      logger.info(`用户 ${uid} 创建提现申请: ${amount} ${tokenId} 到 ${targetAddress}, 需要安全验证: ${requiresVerification}`);

      res.json({
        success: true,
        data: {
          withdrawalId,
          estimateAmount: actualAmount,
          requiresSecureVerification: requiresVerification,
          securityNote: requiresVerification ? '该地址需要双重签名验证，将在验证通过后执行提现' : '提现将正常处理'
        },
        message: '请求成功',
        timestamp: Date.now(),
      } as ApiResponse);
    } catch (error) {
      logger.error('创建提现申请失败:', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: '服务器内部错误',
        timestamp: Date.now(),
      } as ApiResponse);
    }
  }

  /**
   * @swagger
   * /order/create:
   *   post:
   *     tags:
   *       - 业务接口
   *     summary: 创建支付订单
   *     description: 创建用户支付订单，系统自动监听对应钱包地址的转账
   *     security:
   *       - ApiKeyAuth: []
   *       - SignatureAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required:
   *               - orderId
   *               - uid
   *               - orderDetails
   *               - requestAmount
   *               - tokenId
   *               - supportedChains
   *               - timeoutMinutes
   *             properties:
   *               orderId:
   *                 type: string
   *                 description: 企业订单ID，用于标识订单，最长100字符
   *                 maxLength: 100
   *                 pattern: '^[a-zA-Z0-9_]+$'
   *                 example: "e2e_order_1757006870321"
   *               uid:
   *                 type: string
   *                 description: 用户唯一标识符，只能包含字母和数字，最长100字符
   *                 maxLength: 100
   *                 pattern: '^[a-zA-Z0-9]+$'
   *                 example: "e2etestuser001"
   *               orderDetails:
   *                 type: object
   *                 required:
   *                   - title
   *                 properties:
   *                   title:
   *                     type: string
   *                     description: 订单标题，最长200字符
   *                     maxLength: 200
   *                     example: "E2E测试商品"
   *                   description:
   *                     type: string
   *                     description: 订单描述，最长1000字符
   *                     maxLength: 1000
   *                   productId:
   *                     type: string
   *                     description: 商品ID，最长100字符
   *                     maxLength: 100
   *                   productName:
   *                     type: string
   *                     description: 商品名称，最长200字符
   *                     maxLength: 200
   *                     example: "E2E测试商品"
   *                   quantity:
   *                     type: integer
   *                     description: 商品数量，默认1
   *                     minimum: 1
   *                     example: 1
   *                   unitPrice:
   *                     type: string
   *                     description: 单价（最小单位）
   *               requestAmount:
   *                 type: string
   *                 description: 请求支付金额（18位小数精度）
   *                 pattern: '^[0-9]+$'
   *                 example: "50000000000000000"
   *               tokenId:
   *                 type: string
   *                 description: 支付通证类型
   *                 enum: ["0x01", "0x02", "0x03", "0x04"]
   *                 example: "0x01"
   *               supportedChains:
   *                 type: array
   *                 description: 支持的区块链网络ID数组
   *                 items:
   *                   type: string
   *                   enum: ["97", "714", "60", "195", "1"]
   *                 example: ["97"]
   *               timeoutMinutes:
   *                 type: integer
   *                 description: 订单超时时间（分钟），超时后自动取消，最大1440分钟（24小时）
   *                 minimum: 1
   *                 maximum: 1440
   *                 example: 30
   *               remark:
   *                 type: string
   *                 description: 订单备注信息，最长500字符
   *                 maxLength: 500
   *           example:
   *             orderId: "e2e_order_1757006870321"
   *             uid: "e2etestuser001"
   *             orderDetails:
   *               title: "E2E测试商品"
   *               productName: "E2E测试商品"
   *               quantity: 1
   *               price: "0.05"
   *             requestAmount: "50000000000000000"
   *             tokenId: "0x01"
   *             supportedChains: ["97"]
   *             timeoutMinutes: 30
   *     responses:
   *       200:
   *         description: 订单创建成功
   *         content:
   *           application/json:
   *             schema:
   *               allOf:
   *                 - $ref: '#/components/schemas/SuccessResponse'
   *                 - type: object
   *                   properties:
   *                     data:
   *                       type: object
   *                       properties:
   *                         orderId:
   *                           type: string
   *                           example: "e2e_order_1757006870321"
   *                         orderStatus:
   *                           type: string
   *                           enum: ["pending", "paid", "expired", "cancelled"]
   *                           example: "pending"
   *                         uid:
   *                           type: string
   *                           example: "e2etestuser001"
   *                         requestAmount:
   *                           type: string
   *                           example: "50000000000000000"
   *                         tokenId:
   *                           type: string
   *                           example: "0x01"
   *                         tokenSymbol:
   *                           type: string
   *                           example: "BNB"
   *                         supportedChains:
   *                           type: array
   *                           items:
   *                             type: object
   *                             properties:
   *                               chainId:
   *                                 type: string
   *                               chainName:
   *                                 type: string
   *                               walletAddress:
   *                                 type: string
   *                         createdAt:
   *                           type: string
   *                           format: date-time
   *                         expiresAt:
   *                           type: string
   *                           format: date-time
   *                         monitoringStatus:
   *                           type: string
   *                           enum: ["active", "stopped"]
   *                           example: "active"
   *       400:
   *         description: 参数错误
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   *       404:
   *         description: 用户不存在
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   * 
   * 2.3 创建支付订单
   */
  static async createPaymentOrder(req: Request, res: Response) {
    try {
      const { orderId, uid, orderDetails, requestAmount, tokenId, supportedChains, timeoutMinutes, remark } = req.body;
      const enterprise = req.enterprise!;

      // 检查订单ID是否已存在
      const existingOrder = await PaymentOrder.findOne({
        where: {
          orderId,
          enterpriseId: enterprise.id,
        }
      });

      if (existingOrder) {
        return res.status(400).json({
          success: false,
          errorCode: ErrorCode.INVALID_PARAMS,
          message: '订单ID已存在',
          timestamp: Date.now(),
        } as ApiResponse);
      }

      // 检查用户钱包是否存在
      const userWallets = await UserWallet.findAll({
        where: {
          uid,
          enterpriseId: enterprise.id,
          chainId: supportedChains,
          status: 'active'
        }
      });

      if (userWallets.length === 0) {
        return res.status(404).json({
          success: false,
          errorCode: ErrorCode.WITHDRAWAL_NOT_FOUND,
          message: '指定UID的用户钱包地址不存在',
          timestamp: Date.now(),
        } as ApiResponse);
      }

      // 创建支付订单
      const expiresAt = new Date(Date.now() + timeoutMinutes * 60 * 1000);
      const order = await PaymentOrder.create({
        orderId,
        uid,
        enterpriseId: enterprise.id,
        orderDetails,
        requestAmount,
        tokenId,
        supportedChains,
        timeoutMinutes,
        status: 'pending',
        webhookSent: false,
        webhookRetryCount: 0,
        remark,
        expiresAt,
      });

      logger.info(`创建支付订单成功: ${orderId} for user ${uid}`);

      // 使用统一的数据转换服务
      const responseData = SpecializedTransforms.transformPaymentOrder(order, userWallets);

      res.json(DataTransformService.buildApiResponse(
        responseData,
        '订单创建成功，开始监听支付'
      ));
    } catch (error) {
      logger.error('创建支付订单失败:', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: '服务器内部错误',
        timestamp: Date.now(),
      } as ApiResponse);
    }
  }

  /**
   * 2.4 执行安全提现转账
   */
  static async executeSecureWithdrawal(req: Request, res: Response) {
    try {
      const { withdrawalId } = req.params;
      const enterprise = req.enterprise!;

      // 查找提现记录
      const withdrawal = await WithdrawalRecord.findOne({
        where: {
          id: withdrawalId,
          enterpriseId: enterprise.id,
        }
      });

      if (!withdrawal) {
        return res.status(404).json({
          success: false,
          errorCode: ErrorCode.WITHDRAWAL_NOT_FOUND,
          message: '提现记录不存在',
          timestamp: Date.now(),
        } as ApiResponse);
      }

      if (withdrawal.status !== 0) {
        return res.status(400).json({
          success: false,
          errorCode: ErrorCode.INVALID_PARAMS,
          message: '提现记录状态不正确，无法执行',
          timestamp: Date.now(),
        } as ApiResponse);
      }

      // 更新状态为处理中
      await withdrawal.update({ status: 1 });

      // 执行安全转账
      // 使用合并后的TransferScheduler执行安全转账
      const transferScheduler = new TransferScheduler();
      const transferResult = await transferScheduler.executeSecureWithdrawal(
        enterprise.id,
        withdrawal.id,
        withdrawal.targetAddress,
        withdrawal.actualAmount,
        withdrawal.tokenId,
        withdrawal.chainId
      );

      // 更新提现记录状态
      if (transferResult.executed) {
        await withdrawal.update({
          status: 2, // 已完成
          txHash: transferResult.txHash,
          completedAt: new Date(),
        });
      } else {
        await withdrawal.update({
          status: 3, // 失败
          errorMessage: transferResult.error || '转账执行失败',
        });
      }

      logger.info(`提现转账执行结果: ${withdrawalId}, 验证: ${transferResult.verified}, 执行: ${transferResult.executed}`);

      res.json({
        success: true,
        data: {
          withdrawalId,
          verified: transferResult.verified,
          executed: transferResult.executed,
          txHash: transferResult.txHash,
          status: withdrawal.status,
          error: transferResult.error,
        },
        message: transferResult.executed ? '提现执行成功' : '提现执行失败或被跳过',
        timestamp: Date.now(),
      } as ApiResponse);

    } catch (error) {
      logger.error('执行安全提现转账失败:', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: '服务器内部错误',
        timestamp: Date.now(),
      } as ApiResponse);
    }
  }

  /**
   * 2.5 批量执行安全转账
   */
  static async batchExecuteSecureTransfers(req: Request, res: Response) {
    try {
      const { transferRequests } = req.body;
      const enterprise = req.enterprise!;

      if (!Array.isArray(transferRequests) || transferRequests.length === 0) {
        return res.status(400).json({
          success: false,
          errorCode: ErrorCode.INVALID_PARAMS,
          message: '转账请求列表不能为空',
          timestamp: Date.now(),
        } as ApiResponse);
      }

      // 准备批量转账请求
      const batchRequests = transferRequests.map((request: any) => ({
        enterpriseId: enterprise.id,
        fromAddress: request.fromAddress,
        targetAddress: request.targetAddress,
        amount: request.amount,
        tokenId: request.tokenId,
        chainId: request.chainId,
        transferType: request.transferType,
        relatedOrderId: request.relatedOrderId,
        relatedWithdrawalId: request.relatedWithdrawalId,
      }));

      // 执行批量安全转账
      // 使用合并后的TransferScheduler执行批量安全转账
      const transferScheduler = new TransferScheduler();
      const batchResult = await transferScheduler.executeBatchSecureTransfer(batchRequests);

      logger.info(`批量转账执行完成: 总请求 ${batchResult.length}`);

      res.json({
        success: true,
        data: {
          summary: {
            totalRequests: batchResult.length,
            verifiedRequests: batchResult.filter(r => r.verified).length,
            executedTransfers: batchResult.filter(r => r.executed).length,
            failedTransfers: batchResult.filter(r => !r.executed).length,
            verificationRate: batchResult.length > 0 ? 
              (batchResult.filter(r => r.verified).length / batchResult.length * 100).toFixed(2) + '%' : '0%',
            executionRate: batchResult.filter(r => r.verified).length > 0 ? 
              (batchResult.filter(r => r.executed).length / batchResult.filter(r => r.verified).length * 100).toFixed(2) + '%' : '0%',
          },
          results: batchResult.map((result: any, index: number) => ({
            requestIndex: index,
            targetAddress: transferRequests[index].targetAddress,
            verified: result.verified,
            executed: result.executed,
            txHash: result.txHash,
            verificationRecordId: result.verificationRecordId,
            error: result.error,
            message: result.message,
          }))
        },
        message: '批量转账执行完成',
        timestamp: Date.now(),
      } as ApiResponse);

    } catch (error) {
      logger.error('批量执行安全转账失败:', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: '服务器内部错误',
        timestamp: Date.now(),
      } as ApiResponse);
    }
  }

}
