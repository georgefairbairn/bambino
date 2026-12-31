/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as admin from "../admin.js";
import type * as buildInfo from "../buildInfo.js";
import type * as categories from "../categories.js";
import type * as countries from "../countries.js";
import type * as crons from "../crons.js";
import type * as e2e from "../e2e.js";
import type * as e2eLock from "../e2eLock.js";
import type * as errors from "../errors.js";
import type * as feedback from "../feedback.js";
import type * as genderFilter from "../genderFilter.js";
import type * as insights from "../insights.js";
import type * as http from "../http.js";
import type * as kpi from "../kpi.js";
import type * as matches from "../matches.js";
import type * as names from "../names.js";
import type * as nameGender from "../nameGender.js";
import type * as notifications from "../notifications.js";
import type * as partnerNudge from "../partnerNudge.js";
import type * as partners from "../partners.js";
import type * as popularity from "../popularity.js";
import type * as premium from "../premium.js";
import type * as recommender from "../recommender.js";
import type * as recommenderEval from "../recommenderEval.js";
import type * as revenuecat from "../revenuecat.js";
import type * as selections from "../selections.js";
import type * as users from "../users.js";
import type * as validation from "../validation.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  admin: typeof admin;
  buildInfo: typeof buildInfo;
  categories: typeof categories;
  countries: typeof countries;
  crons: typeof crons;
  e2e: typeof e2e;
  e2eLock: typeof e2eLock;
  errors: typeof errors;
  feedback: typeof feedback;
  genderFilter: typeof genderFilter;
  insights: typeof insights;
  http: typeof http;
  kpi: typeof kpi;
  matches: typeof matches;
  names: typeof names;
  nameGender: typeof nameGender;
  notifications: typeof notifications;
  partnerNudge: typeof partnerNudge;
  partners: typeof partners;
  popularity: typeof popularity;
  premium: typeof premium;
  recommender: typeof recommender;
  recommenderEval: typeof recommenderEval;
  revenuecat: typeof revenuecat;
  selections: typeof selections;
  users: typeof users;
  validation: typeof validation;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
