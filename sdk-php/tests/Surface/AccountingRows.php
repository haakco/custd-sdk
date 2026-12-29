<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests\Surface;

use HaakCo\Custd\Accounting as AC;
use HaakCo\Custd\CustdClient;

/** AccountingRows are the conformance rows for bank receipts. */
final class AccountingRows
{
    /** @return list<array{string, string, array<string, string>, \Closure}> */
    public static function rows(): array
    {
        return [
            ['accounting-api GET /api/v1/accounting/bank-lines', 'GET', [], fn (CustdClient $c) => $c->accounting()->listBankLines('open', 'account-1', 'line-0', 10)],
            ['accounting-api GET /api/v1/accounting/bank-lines/{lineUuid}', 'GET', ['lineUuid' => 'line-1'], fn (CustdClient $c) => $c->accounting()->getBankLine('line-1')],
            ['accounting-api POST /api/v1/accounting/bank-lines/{lineUuid}/approve', 'POST', ['lineUuid' => 'line-1'], fn (CustdClient $c) => $c->accounting()->approveBankLine('line-1', new AC\ApproveBankLineRequest('100.00', [new AC\ApprovedMatch('100.00', '100.00', 'invoice-1')]))],
            ['accounting-api POST /api/v1/accounting/bank-lines/{lineUuid}/ignore', 'POST', ['lineUuid' => 'line-1'], fn (CustdClient $c) => $c->accounting()->ignoreBankLine('line-1', new AC\IgnoreBankLineRequest('Interest'))],
            ['accounting-api GET /api/v1/accounting/choices', 'GET', [], fn (CustdClient $c) => $c->accounting()->getAccountingChoices()],
            ['accounting-api POST /api/v1/accounting/environments/{environmentUuid}/invoices', 'POST', ['environmentUuid' => 'env-1'], fn (CustdClient $c) => $c->accounting()->sendReceivableInvoices('env-1', new AC\SendReceivableInvoicesRequest([self::invoice()], 'billing'))],
            ['accounting-api GET /api/v1/accounting/environments/{environmentUuid}/matches', 'GET', ['environmentUuid' => 'env-1'], fn (CustdClient $c) => $c->accounting()->collectReceivableMatches('env-1')],
            ['accounting-api POST /api/v1/accounting/environments/{environmentUuid}/matches/{matchUuid}/result', 'POST', ['environmentUuid' => 'env-1', 'matchUuid' => 'match-1'], fn (CustdClient $c) => $c->accounting()->reportReceivableMatchResult('env-1', 'match-1', new AC\ReportReceivableMatchResultRequest('recorded', self::invoice(), 'match-1'))],
            ['accounting-api GET /api/v1/accounting/environments/{environmentUuid}/match-undos', 'GET', ['environmentUuid' => 'env-1'], fn (CustdClient $c) => $c->accounting()->collectMatchUndos('env-1')],
            ['accounting-api POST /api/v1/accounting/environments/{environmentUuid}/matches/{matchUuid}/undo-result', 'POST', ['environmentUuid' => 'env-1', 'matchUuid' => 'match-1'], fn (CustdClient $c) => $c->accounting()->reportMatchUndo('env-1', 'match-1', new AC\ReportMatchUndoRequest('undone', self::invoice()))],
            ['accounting-api POST /api/v1/accounting/matches/{matchUuid}/undo', 'POST', ['matchUuid' => 'match-1'], fn (CustdClient $c) => $c->accounting()->undoReceivableMatch('match-1', new AC\UndoReceivableMatchRequest('Wrong client', new AC\MoveMatchTarget('100.00', 'invoice-2')))],
            ['accounting-api GET /api/v1/accounting/invoices', 'GET', [], fn (CustdClient $c) => $c->accounting()->listReceivableInvoices('INV-1')],
            ['accounting-api GET /api/v1/accounting/legal-entities', 'GET', [], fn (CustdClient $c) => $c->accounting()->listLegalEntities()],
            ['accounting-api POST /api/v1/accounting/legal-entities', 'POST', [], fn (CustdClient $c) => $c->accounting()->addLegalEntity(new AC\AddLegalEntityRequest('ZA', 3, 'ZAR', 'Example Company', 'Africa/Johannesburg'))],
            ['accounting-api GET /api/v1/accounting/matches', 'GET', [], fn (CustdClient $c) => $c->accounting()->listReceivableMatches('waiting', 10)],
            ['accounting-api GET /api/v1/accounting/payment-accounts', 'GET', [], fn (CustdClient $c) => $c->accounting()->listPaymentAccounts()],
            ['accounting-api POST /api/v1/accounting/payment-accounts', 'POST', [], fn (CustdClient $c) => $c->accounting()->addPaymentAccount(new AC\AddPaymentAccountRequest('ZAR', 'entity-1', 'Main account'))],
            ['accounting-api POST /api/v1/accounting/payment-accounts/{accountUuid}/statements', 'POST', ['accountUuid' => 'account-1'], fn (CustdClient $c) => $c->accounting()->uploadBankStatement('account-1', new AC\UploadBankStatementRequest('RGF0ZQ=='))],
            ['accounting-api POST /api/v1/accounting/payment-accounts/{accountUuid}/statements/preview', 'POST', ['accountUuid' => 'account-1'], fn (CustdClient $c) => $c->accounting()->previewBankStatement('account-1', new AC\PreviewBankStatementRequest('RGF0ZQ==', null, self::mapping()))],
            ['accounting-api GET /api/v1/accounting/statement-layouts', 'GET', [], fn (CustdClient $c) => $c->accounting()->listStatementLayouts()],
            ['accounting-api POST /api/v1/accounting/statement-layouts', 'POST', [], fn (CustdClient $c) => $c->accounting()->createStatementLayout(new AC\SaveStatementLayoutRequest(self::mapping(), 'Example bank'))],
            ['accounting-api PUT /api/v1/accounting/statement-layouts/{layoutUuid}', 'PUT', ['layoutUuid' => 'layout-1'], fn (CustdClient $c) => $c->accounting()->updateStatementLayout('layout-1', new AC\SaveStatementLayoutRequest(self::mapping(), 'Example bank'))],
            ['accounting-api DELETE /api/v1/accounting/statement-layouts/{layoutUuid}', 'DELETE', ['layoutUuid' => 'layout-1'], fn (CustdClient $c) => $c->accounting()->deleteStatementLayout('layout-1')],
            ['accounting-api GET /api/v1/accounting/statements', 'GET', [], fn (CustdClient $c) => $c->accounting()->listBankStatements(10)],
            ['accounting-api GET /api/v1/accounting/status', 'GET', [], fn (CustdClient $c) => $c->accounting()->getAccountingStatus()],
        ];
    }

    private static function mapping(): AC\StatementMapping
    {
        return new AC\StatementMapping(['Date', 'Amount'], new AC\StatementDayColumn(0, 'YYYY-MM-DD'), ',', true, new AC\StatementMoneyColumns('.', 'signed', 1), new AC\StatementTextColumns(2));
    }

    private static function invoice(): AC\SentReceivableInvoice
    {
        return new AC\SentReceivableInvoice('Example Client', 'ZAR', 'INV-1', '100.00', 'inv-1', 1);
    }
}
