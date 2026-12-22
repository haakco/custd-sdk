<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/**
 * SiteAIProvider names the values of SiteAISettings.aiProvider, SiteAISettingsRequest.aiProvider.
 * Platform mode is always DeepSeek. A value Custd adds later still decodes as a plain string.
 */
final class SiteAIProvider
{
    public const DEEPSEEK = 'deepseek';
    public const OPENAI = 'openai';
    public const ANTHROPIC = 'anthropic';
    public const GOOGLE = 'google';
    public const META = 'meta';
}
