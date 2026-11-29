import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { apiGet, type QueryParams } from "@/lib/api-client";
import type {
  ActivityResponse,
  AnomalyListParams,
  AnomalyRecord,
  AnomalySummaryResponse,
  AssociationSummaryResponse,
  ClusterDetail,
  ClusterMember,
  ClusterMembersParams,
  ClustersResponse,
  DateRange,
  EvaluationResponse,
  HealthResponse,
  Itemset,
  OverviewResponse,
  RadarUser,
  Paginated,
  ReportSummaryResponse,
  RiskSummaryResponse,
  Rule,
  RuleDetailResponse,
  RuleListParams,
  UserEvidence,
  UserListParams,
  UserProfile,
  UserRiskRow,
  UserTimelineResponse,
} from "@/types/api";

function get<T>(url: string, params?: object, signal?: AbortSignal) {
  return apiGet<T>(url, params as QueryParams | undefined, signal);
}

export function useHealth() {
  return useQuery({
    queryKey: ["health"],
    queryFn: ({ signal }) => get<HealthResponse>("/health", undefined, signal),
    staleTime: 60_000,
    refetchInterval: 60_000,
  });
}

export function useEvaluation() {
  return useQuery({
    queryKey: ["evaluation"],
    queryFn: ({ signal }) => get<EvaluationResponse>("/evaluation", undefined, signal),
    staleTime: Infinity,
  });
}

export function useOverview(range: DateRange) {
  return useQuery({
    queryKey: ["dashboard", "overview", range],
    queryFn: ({ signal }) => get<OverviewResponse>("/dashboard/overview", range, signal),
    placeholderData: keepPreviousData,
  });
}

export function useRiskSummary(range: DateRange) {
  return useQuery({
    queryKey: ["risk", "summary", range],
    queryFn: ({ signal }) => get<RiskSummaryResponse>("/risk/summary", range, signal),
    placeholderData: keepPreviousData,
  });
}

export function useUserList(params: UserListParams) {
  return useQuery({
    queryKey: ["users", "list", params],
    queryFn: ({ signal }) => get<Paginated<UserRiskRow>>("/risk/users", params, signal),
    placeholderData: keepPreviousData,
  });
}

export function useUserProfile(userId: string | undefined) {
  return useQuery({
    queryKey: ["users", userId, "profile"],
    queryFn: ({ signal }) => get<UserProfile>(`/users/${userId}`, undefined, signal),
    enabled: Boolean(userId),
    retry: false,
  });
}

export function useUserTimeline(userId: string | undefined, range: DateRange) {
  return useQuery({
    queryKey: ["users", userId, "timeline", range],
    queryFn: ({ signal }) => get<UserTimelineResponse>(`/users/${userId}/timeline`, range, signal),
    enabled: Boolean(userId),
    placeholderData: keepPreviousData,
    retry: false,
  });
}

export function useUserEvidence(userId: string | undefined, date: string | null) {
  return useQuery({
    queryKey: ["users", userId, "evidence", date],
    queryFn: ({ signal }) => get<UserEvidence>(`/users/${userId}/evidence`, { date }, signal),
    enabled: Boolean(userId && date),
  });
}

export function useAnomalySummary(range: DateRange) {
  return useQuery({
    queryKey: ["anomalies", "summary", range],
    queryFn: ({ signal }) => get<AnomalySummaryResponse>("/anomalies/summary", range, signal),
    placeholderData: keepPreviousData,
  });
}

export function useAnomalyList(params: AnomalyListParams) {
  return useQuery({
    queryKey: ["anomalies", "list", params],
    queryFn: ({ signal }) => get<Paginated<AnomalyRecord>>("/anomalies", params, signal),
    placeholderData: keepPreviousData,
  });
}

export function useClusters() {
  return useQuery({
    queryKey: ["clusters"],
    queryFn: ({ signal }) => get<ClustersResponse>("/clusters", undefined, signal),
    staleTime: Infinity,
  });
}

export function useCluster(clusterId: number | null) {
  return useQuery({
    queryKey: ["clusters", clusterId],
    queryFn: ({ signal }) => get<ClusterDetail>(`/clusters/${clusterId}`, undefined, signal),
    enabled: clusterId !== null,
    placeholderData: keepPreviousData,
  });
}

export function useClusterMembers(clusterId: number | null, params: ClusterMembersParams) {
  return useQuery({
    queryKey: ["clusters", clusterId, "members", params],
    queryFn: ({ signal }) =>
      get<Paginated<ClusterMember> & { cluster_id: number }>(`/clusters/${clusterId}/members`, params, signal),
    enabled: clusterId !== null,
    placeholderData: keepPreviousData,
  });
}

export function useAssociationSummary(range: DateRange) {
  return useQuery({
    queryKey: ["association", "summary", range],
    queryFn: ({ signal }) => get<AssociationSummaryResponse>("/association/summary", range, signal),
    placeholderData: keepPreviousData,
  });
}

export function useRules(params: RuleListParams) {
  return useQuery({
    queryKey: ["association", "rules", params],
    queryFn: ({ signal }) => get<Paginated<Rule>>("/association/rules", params, signal),
    placeholderData: keepPreviousData,
  });
}

export function useRuleDetail(ruleId: string | null, range: DateRange, page: number) {
  return useQuery({
    queryKey: ["association", "rules", ruleId, range, page],
    queryFn: ({ signal }) =>
      get<RuleDetailResponse>(`/association/rules/${ruleId}`, { ...range, page, page_size: 10 }, signal),
    enabled: Boolean(ruleId),
    placeholderData: keepPreviousData,
  });
}

export function useItemsets(params: { page: number; page_size: number; size?: number; search?: string }) {
  return useQuery({
    queryKey: ["association", "itemsets", params],
    queryFn: ({ signal }) => get<Paginated<Itemset>>("/association/itemsets", params, signal),
    placeholderData: keepPreviousData,
  });
}

export function useActivity(range: DateRange) {
  return useQuery({
    queryKey: ["analytics", "activity", range],
    queryFn: ({ signal }) => get<ActivityResponse>("/analytics/activity", range, signal),
    placeholderData: keepPreviousData,
  });
}

export function useReportSummary(range: DateRange) {
  return useQuery({
    queryKey: ["reports", "summary", range],
    queryFn: ({ signal }) => get<ReportSummaryResponse>("/reports/summary", range, signal),
    placeholderData: keepPreviousData,
  });
}

export function useRadar() {
  return useQuery({
    queryKey: ["risk", "radar"],
    queryFn: ({ signal }) => get<{ items: RadarUser[] }>("/risk/radar", undefined, signal),
    staleTime: Infinity,
  });
}
