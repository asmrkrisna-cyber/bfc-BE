import { Request, Response } from 'express';
import {
  getActiveShiftRecord,
  startShiftService,
  closeShiftService,
  getShiftHistoryService,
  getActiveShiftSummaryService,
} from '../services/shift.service';
import { asyncHandler, createHttpError } from '../middlewares/error.middleware';

export const startShift = asyncHandler(async (req: Request, res: Response) => {
  const { cashierName, shiftStatus, startingCash } = req.body;
  const result = await startShiftService(cashierName, shiftStatus, Number(startingCash) || 0);
  return res.status(201).json({
    success: true,
    message: 'Shift berhasil dimulai!',
    shiftId: result.shiftId,
    cashierName: result.cashierName,
    startingCash: result.startingCash,
  });
});

export const getActiveShift = asyncHandler(async (_req: Request, res: Response) => {
  const activeShift = await getActiveShiftRecord();
  if (!activeShift) {
    return res.status(200).json({ active: false, message: 'Belum ada shift' });
  }

  return res.status(200).json({
    active: true,
    shift: activeShift,
  });
});

export const closeShift = asyncHandler(async (req: Request, res: Response) => {
  const { shiftId } = req.body;
  const summary = await closeShiftService(Number(shiftId));
  if (!summary) {
    throw createHttpError(404, 'Shift tidak ditemukan');
  }

  return res.status(200).json({
    success: true,
    message: 'Shift berhasil ditutup',
    summary,
  });
});

export const getShiftHistory = asyncHandler(async (_req: Request, res: Response) => {
  const history = await getShiftHistoryService();
  return res.status(200).json(history);
});

export const getShiftSummary = asyncHandler(async (_req: Request, res: Response) => {
  const summary = await getActiveShiftSummaryService();
  if (!summary) {
    return res.status(200).json({ active: false, message: 'Tidak ada shift aktif' });
  }

  return res.status(200).json(summary);
});
