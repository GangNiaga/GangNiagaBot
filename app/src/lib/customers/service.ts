import {
  queryApplyMerge as applyCustomerMerge,
  queryFindDuplicates,
  queryGetLineage as getCustomerMergeLineage,
  queryProposeMerge as proposeCustomerMerge,
} from "./queries";
import { mutateLinkPayment as linkCustomerToPayment } from "./mutations";

export const findCustomersWithDuplicates = (
  companyId: string,
  email: string,
) => queryFindDuplicates(email, companyId);

export {
  proposeCustomerMerge,
  applyCustomerMerge,
  linkCustomerToPayment,
  getCustomerMergeLineage,
};
