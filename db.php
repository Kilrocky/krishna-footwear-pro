<?php

declare(strict_types=1);

/**
 * MongoDB connection helper for PHP scripts that need to access
 * the same database used by the Node.js backend.
 */

function loadEnvValues(string $filePath): array
{
    if (!is_file($filePath)) {
        return [];
    }

    $values = [];
    $lines = file($filePath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);

    foreach ($lines as $line) {
        $line = trim($line);

        if ($line === '' || str_starts_with($line, '#')) {
            continue;
        }

        [$key, $value] = array_pad(explode('=', $line, 2), 2, '');
        $key = trim($key);
        $value = trim($value);

        if ($key === '') {
            continue;
        }

        if (
            (str_starts_with($value, '"') && str_ends_with($value, '"')) ||
            (str_starts_with($value, "'") && str_ends_with($value, "'"))
        ) {
            $value = substr($value, 1, -1);
        }

        $values[$key] = $value;
    }

    return $values;
}

function getMongoDatabaseName(string $mongoUri): string
{
    $path = parse_url($mongoUri, PHP_URL_PATH);
    $database = trim((string) $path, '/');

    return $database !== '' ? $database : 'krishna-footwear';
}

$envValues = loadEnvValues(__DIR__ . '/backend/.env');
$mongoUri = getenv('MONGO_URI') ?: ($envValues['MONGO_URI'] ?? '');

if ($mongoUri === '') {
    throw new RuntimeException('MONGO_URI is missing. Set it in the environment or backend/.env.');
}

if (!class_exists(MongoDB\Driver\Manager::class)) {
    throw new RuntimeException(
        'The PHP MongoDB extension is not installed. Install/ext-enable "mongodb" to use db.php.'
    );
}

$mongoManager = new MongoDB\Driver\Manager($mongoUri);
$mongoDatabase = getMongoDatabaseName($mongoUri);

/**
 * Run a MongoDB command against the configured database.
 */
function mongoCommand(array $command): MongoDB\Driver\Cursor
{
    global $mongoManager, $mongoDatabase;

    return $mongoManager->executeCommand($mongoDatabase, new MongoDB\Driver\Command($command));
}

/**
 * Build a full namespace like "krishna-footwear.products".
 */
function mongoNamespace(string $collection): string
{
    global $mongoDatabase;

    return $mongoDatabase . '.' . $collection;
}

