import { type ApiRequester, type RequestOptions } from "./request.js";
/** Approve mcp approval request. */
export type ApproveMCPApprovalRequest = {
    /** Secret: never log it. */
    proof: string;
};
/** Mcp approval. */
export type MCPApproval = {
    request: MCPApprovalRequest;
    names: MCPApprovalName[];
    uuid: string;
    status: MCPApprovalStatus;
    operation: MCPApprovalOperation;
    askedBy: MCPApprovalParty;
    createdAt: string;
    expiresAt: string;
    company?: MCPApprovalCompany;
};
/** Mcp approval company. */
export type MCPApprovalCompany = {
    slug: string;
    name: string;
};
/** Mcp approval header. */
export type MCPApprovalHeader = {
    name: string;
    value: string;
};
/** Mcp approval list. */
export type MCPApprovalList = {
    approvals: MCPApprovalSummary[];
};
/** Mcp approval name. */
export type MCPApprovalName = {
    id: string;
    kind: string;
    name: string;
    detail?: string;
};
/** Mcp approval operation. */
export type MCPApprovalOperation = {
    id: string;
    summary: string;
    ask: MCPApprovalOperationAsk;
};
/** Mcp approval operation ask. */
export type MCPApprovalOperationAsk = "platform" | "money" | "customer_mail" | "deletion";
/** Mcp approval party. */
export type MCPApprovalParty = {
    name: string;
    app: string;
    clientId: string;
    isMachine: boolean;
    email?: string;
};
/** Mcp approval proof start. */
export type MCPApprovalProofStart = {
    /** Secret: never log it. */
    confirmUrl: string;
    expiresAt: string;
};
/** Mcp approval request. */
export type MCPApprovalRequest = {
    method: string;
    path: string;
    headers: MCPApprovalHeader[];
    body?: string;
    query?: string;
};
/** Mcp approval status. */
export type MCPApprovalStatus = "waiting" | "approved" | "refused" | "used" | "expired";
/** Mcp approval summary. */
export type MCPApprovalSummary = {
    uuid: string;
    status: MCPApprovalStatus;
    operation: MCPApprovalOperation;
    askedBy: MCPApprovalParty;
    createdAt: string;
    expiresAt: string;
    company?: MCPApprovalCompany;
};
/** Requests of AI tools and machines that wait for a person's approval. */
export declare class McpApprovalAdminClient {
    private readonly request;
    constructor(request: ApiRequester);
    /** List the requests that wait for your approval. */
    list(options?: RequestOptions): Promise<MCPApprovalList>;
    /**
     * Read one request of an AI tool or a machine.
     * @param approvalUuid Approval UUID.
     */
    get(approvalUuid: string, options?: RequestOptions): Promise<MCPApproval>;
    /**
     * Approve one request, once.
     * @param approvalUuid Approval UUID.
     */
    approve(approvalUuid: string, body: ApproveMCPApprovalRequest, options?: RequestOptions): Promise<MCPApproval>;
    /**
     * Start the passkey or authenticator check for one approval.
     * @param approvalUuid Approval UUID.
     */
    startProof(approvalUuid: string, options?: RequestOptions): Promise<MCPApprovalProofStart>;
    /**
     * Refuse one request.
     * @param approvalUuid Approval UUID.
     */
    refuse(approvalUuid: string, options?: RequestOptions): Promise<MCPApproval>;
}
