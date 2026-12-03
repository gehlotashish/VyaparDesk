import { asyncHandler, AppError } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';

export const createUserScopedCrud = (
  Model,
  resourceName,
  { sort = { createdAt: -1 }, onAfterUpdate } = {}
) => ({
  list: asyncHandler(async (req, res) => {
    const items = await Model.find({ userId: req.user.sub }).sort(sort).lean();
    const mapped = items.map((doc) => ({ ...doc, id: String(doc._id) }));
    return sendSuccess(res, mapped, `${resourceName} list fetched`);
  }),

  create: asyncHandler(async (req, res) => {
    const created = await Model.create({ ...req.body, userId: req.user.sub });
    const obj = created.toObject();
    return sendSuccess(res, { ...obj, id: String(obj._id) }, `${resourceName} created`, 201);
  }),

  update: asyncHandler(async (req, res) => {
    const body = { ...req.body };
    delete body.userId;
    delete body._id;

    const updated = await Model.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.sub },
      { $set: body },
      { new: true, runValidators: true }
    ).lean();

    if (!updated) {
      throw new AppError(`${resourceName} not found.`, 404);
    }

    if (typeof onAfterUpdate === 'function') {
      await onAfterUpdate(updated, req);
    }

    return sendSuccess(res, { ...updated, id: String(updated._id) }, `${resourceName} updated`);
  }),

  remove: asyncHandler(async (req, res) => {
    const deleted = await Model.findOneAndDelete({
      _id: req.params.id,
      userId: req.user.sub,
    });

    if (!deleted) {
      throw new AppError(`${resourceName} not found.`, 404);
    }

    return sendSuccess(res, { id: String(deleted._id) }, `${resourceName} deleted`);
  }),
});
