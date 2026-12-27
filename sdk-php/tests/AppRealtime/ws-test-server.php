<?php

declare(strict_types=1);

/**
 * Minimal RFC 6455 WebSocket test server controlled over STDIN/STDOUT JSON lines.
 * Used exclusively by PHPUnit tests in tests/AppRealtime/.
 */

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

$server = stream_socket_server('tcp://127.0.0.1:0', $errno, $errstr);
if (!is_resource($server)) {
    fwrite(STDERR, "Failed to bind test server ({$errno}): {$errstr}\n");
    exit(1);
}
stream_set_blocking($server, false);
stream_set_blocking(STDIN, false);

$name = stream_socket_get_name($server, false);
if (!is_string($name) || !preg_match('/:(\d+)$/', $name, $matches)) {
    fwrite(STDERR, "Failed to read bound port\n");
    exit(1);
}
$port = (int) $matches[1];

/** @param array<string, mixed> $event */
function emitEvent(array $event): void
{
    fwrite(STDOUT, json_encode($event, JSON_THROW_ON_ERROR) . "\n");
    fflush(STDOUT);
}

function encodeServerFrame(int $opcode, string $payload, bool $fin = true): string
{
    $first = ($fin ? 0x80 : 0x00) | ($opcode & 0x0F);
    $len = strlen($payload);
    if ($len <= 125) {
        $header = pack('CC', $first, $len);
    } elseif ($len <= 65535) {
        $header = pack('CCn', $first, 126, $len);
    } else {
        $header = pack('CCJ', $first, 127, $len);
    }

    return $header . $payload;
}

/**
 * @return array{opcode: int, masked: bool, payload: string, fin: bool}|null
 */
function tryDecodeClientFrame(string &$buffer): ?array
{
    $avail = strlen($buffer);
    if ($avail < 2) {
        return null;
    }
    $b0 = ord($buffer[0]);
    $b1 = ord($buffer[1]);
    $fin = ($b0 & 0x80) !== 0;
    $opcode = $b0 & 0x0F;
    $masked = ($b1 & 0x80) !== 0;
    $len = $b1 & 0x7F;
    $offset = 2;

    if ($len === 126) {
        if ($avail < $offset + 2) {
            return null;
        }
        $unpacked = unpack('nlen', substr($buffer, $offset, 2));
        $len = is_array($unpacked) ? (int) $unpacked['len'] : 0;
        $offset += 2;
    } elseif ($len === 127) {
        if ($avail < $offset + 8) {
            return null;
        }
        $unpacked = unpack('Jlen', substr($buffer, $offset, 8));
        $len = is_array($unpacked) ? (int) $unpacked['len'] : 0;
        $offset += 8;
    }

    $mask = '';
    if ($masked) {
        if ($avail < $offset + 4) {
            return null;
        }
        $mask = substr($buffer, $offset, 4);
        $offset += 4;
    }

    if ($avail < $offset + $len) {
        return null;
    }

    $payload = $len > 0 ? substr($buffer, $offset, $len) : '';
    if ($masked && $len > 0) {
        $repeated = str_repeat($mask, intdiv($len, 4)) . substr($mask, 0, $len % 4);
        $payload = $payload ^ $repeated;
    }

    $buffer = substr($buffer, $offset + $len);

    return [
        'opcode' => $opcode,
        'masked' => $masked,
        'payload' => $payload,
        'fin' => $fin,
    ];
}

function sendRaw(mixed $stream, string $bytes): void
{
    if (!is_resource($stream)) {
        return;
    }
    set_error_handler(static fn (): bool => true);
    try {
        while ($bytes !== '') {
            $written = fwrite($stream, $bytes);
            if ($written === false || $written === 0) {
                break;
            }
            $bytes = substr($bytes, $written);
        }
    } finally {
        restore_error_handler();
    }
}

$stdinBuffer = '';
$nextConnId = 0;
/** @var array<int, array{id: int, stream: resource, handshakeDone: bool, buffer: string}> */
$clients = [];
$config = [
    'autoPongJson' => true,
    'autoPongControl' => true,
    'autoReady' => true,
    'autoSubscribe' => true,
    'heartbeatSeconds' => 30,
    'maxSubscriptions' => 16,
    'subscribeRevision' => 1,
    'closeOnHello' => null,
];

emitEvent(['event' => 'listening', 'port' => $port]);

while (true) {
    $read = [$server, STDIN];
    foreach ($clients as $client) {
        $read[] = $client['stream'];
    }
    $write = null;
    $except = null;

    set_error_handler(static fn (): bool => true);
    $changed = stream_select($read, $write, $except, 0, 50_000);
    restore_error_handler();

    if ($changed === false) {
        break;
    }

    if (in_array(STDIN, $read, true)) {
        $chunk = fread(STDIN, 65536);
        if ($chunk === '' && feof(STDIN)) {
            break;
        }
        if (is_string($chunk) && $chunk !== '') {
            $stdinBuffer .= $chunk;
            while (($nl = strpos($stdinBuffer, "\n")) !== false) {
                $line = trim(substr($stdinBuffer, 0, $nl));
                $stdinBuffer = substr($stdinBuffer, $nl + 1);
                if ($line === '') {
                    continue;
                }
                $cmd = json_decode($line, true);
                if (!is_array($cmd)) {
                    continue;
                }
                $cmdName = $cmd['cmd'] ?? '';
                if ($cmdName === 'quit') {
                    break 2;
                }
                if ($cmdName === 'config') {
                    foreach ($cmd as $k => $v) {
                        if ($k !== 'cmd') {
                            $config[$k] = $v;
                        }
                    }
                    emitEvent(['event' => 'configured']);
                    continue;
                }
                $targetId = isset($cmd['connId']) ? (int) $cmd['connId'] : array_key_last($clients);
                if ($targetId === null || !isset($clients[$targetId])) {
                    continue;
                }
                $targetStream = $clients[$targetId]['stream'];
                if ($cmdName === 'send_text') {
                    sendRaw($targetStream, encodeServerFrame(0x1, (string) ($cmd['payload'] ?? '')));
                } elseif ($cmdName === 'send_fragmented') {
                    $payload = (string) ($cmd['payload'] ?? '');
                    $mid = max(1, intdiv(strlen($payload), 2));
                    sendRaw($targetStream, encodeServerFrame(0x1, substr($payload, 0, $mid), false));
                    sendRaw($targetStream, encodeServerFrame(0x0, substr($payload, $mid), true));
                } elseif ($cmdName === 'send_ping') {
                    sendRaw($targetStream, encodeServerFrame(0x9, (string) ($cmd['payload'] ?? '')));
                } elseif ($cmdName === 'send_close') {
                    $code = (int) ($cmd['code'] ?? 1000);
                    $reason = (string) ($cmd['reason'] ?? '');
                    sendRaw($targetStream, encodeServerFrame(0x8, pack('n', $code) . $reason));
                } elseif ($cmdName === 'drop') {
                    fclose($targetStream);
                    unset($clients[$targetId]);
                    emitEvent(['event' => 'disconnected', 'connId' => $targetId]);
                }
            }
        }
    }

    if (in_array($server, $read, true)) {
        set_error_handler(static fn (): bool => true);
        $conn = stream_socket_accept($server, 0);
        restore_error_handler();
        if (is_resource($conn)) {
            stream_set_blocking($conn, false);
            $nextConnId += 1;
            $clients[$nextConnId] = [
                'id' => $nextConnId,
                'stream' => $conn,
                'handshakeDone' => false,
                'buffer' => '',
            ];
        }
    }

    foreach (array_keys($clients) as $id) {
        if (!isset($clients[$id])) {
            continue;
        }
        $stream = $clients[$id]['stream'];
        if (!in_array($stream, $read, true)) {
            continue;
        }

        set_error_handler(static fn (): bool => true);
        $chunk = fread($stream, 65536);
        restore_error_handler();

        if ($chunk === false || ($chunk === '' && feof($stream))) {
            fclose($stream);
            unset($clients[$id]);
            emitEvent(['event' => 'disconnected', 'connId' => $id]);
            continue;
        }

        $clients[$id]['buffer'] .= $chunk;

        if (!$clients[$id]['handshakeDone']) {
            $sep = strpos($clients[$id]['buffer'], "\r\n\r\n");
            if ($sep === false) {
                continue;
            }
            $headerBlock = substr($clients[$id]['buffer'], 0, $sep);
            $clients[$id]['buffer'] = substr($clients[$id]['buffer'], $sep + 4);
            $key = '';
            $requestLine = strtok($headerBlock, "\r\n") ?: '';
            if (preg_match('/^Sec-WebSocket-Key:\s*(.+)$/mi', $headerBlock, $matches)) {
                $key = trim($matches[1]);
            }
            $accept = base64_encode(hash('sha1', $key . WS_GUID, true));
            $response = "HTTP/1.1 101 Switching Protocols\r\n"
                . "Upgrade: websocket\r\n"
                . "Connection: Upgrade\r\n"
                . "Sec-WebSocket-Accept: {$accept}\r\n\r\n";
            sendRaw($stream, $response);
            $clients[$id]['handshakeDone'] = true;
            emitEvent(['event' => 'connected', 'connId' => $id, 'request' => $requestLine]);
        }

        while (isset($clients[$id]) && ($frame = tryDecodeClientFrame($clients[$id]['buffer'])) !== null) {
            $event = [
                'event' => 'client_frame',
                'connId' => $id,
                'opcode' => $frame['opcode'],
                'masked' => $frame['masked'],
                'payload' => $frame['opcode'] === 0x8 ? '' : $frame['payload'],
            ];
            if ($frame['opcode'] === 0x8 && strlen($frame['payload']) >= 2) {
                $unpacked = unpack('ncode', substr($frame['payload'], 0, 2));
                $event['closeCode'] = is_array($unpacked) ? (int) $unpacked['code'] : 1006;
                $event['closeReason'] = substr($frame['payload'], 2);
                $event['payload'] = $event['closeReason'];
            }
            emitEvent($event);

            if ($frame['opcode'] === 0x9 && $config['autoPongControl']) {
                sendRaw($stream, encodeServerFrame(0xA, $frame['payload']));
                continue;
            }

            if ($frame['opcode'] === 0x8) {
                sendRaw($stream, encodeServerFrame(0x8, $frame['payload']));
                fclose($stream);
                unset($clients[$id]);
                emitEvent(['event' => 'disconnected', 'connId' => $id]);
                break;
            }

            if ($frame['opcode'] === 0x1) {
                $msg = json_decode($frame['payload'], true);
                if (!is_array($msg)) {
                    continue;
                }
                $type = $msg['type'] ?? '';
                if ($type === 'hello') {
                    if (is_int($config['closeOnHello'])) {
                        $code = $config['closeOnHello'];
                        $config['closeOnHello'] = null;
                        sendRaw($stream, encodeServerFrame(0x8, pack('n', $code) . 'refused'));
                        fclose($stream);
                        unset($clients[$id]);
                        emitEvent(['event' => 'disconnected', 'connId' => $id]);
                        break;
                    }
                    if ($config['autoReady']) {
                        $ready = json_encode([
                            'type' => 'ready',
                            'mode' => 'app',
                            'heartbeatSeconds' => $config['heartbeatSeconds'],
                            'maxSubscriptions' => $config['maxSubscriptions'],
                        ], JSON_THROW_ON_ERROR);
                        sendRaw($stream, encodeServerFrame(0x1, $ready));
                    }
                } elseif ($type === 'subscribe' && $config['autoSubscribe']) {
                    $sub = json_encode([
                        'type' => 'subscribed',
                        'subscription' => $msg['subscription'] ?? '',
                        'channel' => $msg['channel'] ?? '',
                        'revision' => $config['subscribeRevision'],
                    ], JSON_THROW_ON_ERROR);
                    sendRaw($stream, encodeServerFrame(0x1, $sub));
                } elseif ($type === 'ping' && $config['autoPongJson']) {
                    sendRaw($stream, encodeServerFrame(0x1, json_encode(['type' => 'pong'], JSON_THROW_ON_ERROR)));
                }
            }
        }
    }
}

foreach ($clients as $client) {
    fclose($client['stream']);
}
fclose($server);
