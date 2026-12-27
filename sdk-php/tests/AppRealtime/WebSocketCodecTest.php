<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests\AppRealtime;

use HaakCo\Custd\AppRealtime\AppPushSubscriber;
use HaakCo\Custd\AppRealtime\AppRealtimeException;
use HaakCo\Custd\AppRealtime\WebSocketCodec;
use HaakCo\Custd\AppRealtime\WebSocketFrame;
use PHPUnit\Framework\TestCase;

final class WebSocketCodecTest extends TestCase
{
    public function testComputesRfc6455AcceptKeyVector(): void
    {
        self::assertSame(
            's3pPLMBiTxaQ9kYGzzhZRbK+xOo=',
            WebSocketCodec::computeAcceptKey('dGhlIHNhbXBsZSBub25jZQ=='),
        );
    }

    public function testBuildsUpgradeRequestWithOptionalOrigin(): void
    {
        $request = WebSocketCodec::buildUpgradeRequest(
            'api.example.test:8443',
            '/api/v1/realtime?foo=bar',
            'dGhlIHNhbXBsZSBub25jZQ==',
            'https://app.example.test',
        );

        self::assertStringContainsString("GET /api/v1/realtime?foo=bar HTTP/1.1\r\n", $request);
        self::assertStringContainsString("Host: api.example.test:8443\r\n", $request);
        self::assertStringContainsString("Upgrade: websocket\r\n", $request);
        self::assertStringContainsString("Connection: Upgrade\r\n", $request);
        self::assertStringContainsString("Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n", $request);
        self::assertStringContainsString("Sec-WebSocket-Version: 13\r\n", $request);
        self::assertStringContainsString("Origin: https://app.example.test\r\n", $request);
    }

    public function testValidatesHandshakeResponseAndRejectsInvalidAccept(): void
    {
        $expected = WebSocketCodec::computeAcceptKey('dGhlIHNhbXBsZSBub25jZQ==');
        $valid = "HTTP/1.1 101 Switching Protocols\r\n"
            . "Upgrade: websocket\r\n"
            . "Connection: keep-alive, Upgrade\r\n"
            . "Sec-WebSocket-Accept: {$expected}";

        WebSocketCodec::validateHandshakeResponse($valid, $expected);

        $invalidAccept = str_replace($expected, 'wrong-accept==', $valid);
        $this->expectException(AppRealtimeException::class);
        WebSocketCodec::validateHandshakeResponse($invalidAccept, $expected);
    }

    public function testEncodesMaskedClientFramesAndDecodesAllLengthEncodings(): void
    {
        foreach ([0, 12, 126, 70_000] as $length) {
            $payload = str_repeat('A', $length);
            $encoded = WebSocketCodec::encodeClientFrame(WebSocketFrame::OPCODE_TEXT, $payload, 'mask');

            self::assertSame(0x81, ord($encoded[0]));
            self::assertNotSame(0, ord($encoded[1]) & 0x80, 'Client frame must be masked');

            $half = substr($encoded, 0, max(1, intdiv(strlen($encoded), 2)));
            self::assertNull(WebSocketCodec::tryDecodeFrame($half, 100_000));

            $buffer = $encoded . 'tail';
            $decoded = WebSocketCodec::tryDecodeFrame($buffer, 100_000);
            self::assertNotNull($decoded);
            self::assertSame(WebSocketFrame::OPCODE_TEXT, $decoded->opcode);
            self::assertTrue($decoded->fin);
            self::assertSame($payload, $decoded->payload);
            self::assertSame('tail', $buffer);
        }
    }

    public function testEncodesAndDecodesCloseFrameCodeAndReason(): void
    {
        $buffer = WebSocketCodec::encodeCloseFrame(AppPushSubscriber::CLOSE_EXPIRED, 'grant expired', '1234');
        $frame = WebSocketCodec::tryDecodeFrame($buffer, 1024);

        self::assertNotNull($frame);
        self::assertSame(WebSocketFrame::OPCODE_CLOSE, $frame->opcode);
        self::assertSame(AppPushSubscriber::CLOSE_EXPIRED, $frame->closeCode());
        self::assertSame('grant expired', $frame->closeReason());
    }

    public function testRejectsOversizedFrameAndReservedBits(): void
    {
        $oversized = WebSocketCodec::encodeClientFrame(WebSocketFrame::OPCODE_TEXT, str_repeat('x', 20), '1234');
        try {
            WebSocketCodec::tryDecodeFrame($oversized, 10);
            self::fail('Expected oversized frame exception.');
        } catch (AppRealtimeException $e) {
            self::assertStringContainsString('exceeds limit', $e->getMessage());
        }

        $badRsv = "\xC1\x00";
        $this->expectException(AppRealtimeException::class);
        WebSocketCodec::tryDecodeFrame($badRsv, 1024);
    }

    public function testDerivesRealtimeUrlFromApiOrigin(): void
    {
        self::assertSame('ws://localhost:8080/api/v1/realtime', AppPushSubscriber::realtimeUrl('http://localhost:8080/'));
        self::assertSame('wss://api.custd.com/api/v1/realtime', AppPushSubscriber::realtimeUrl('https://api.custd.com'));
        self::assertSame('wss://api.custd.com/api/v1/realtime', AppPushSubscriber::realtimeUrl('wss://api.custd.com/'));

        $this->expectException(AppRealtimeException::class);
        AppPushSubscriber::realtimeUrl('ftp://api.custd.com');
    }
}
