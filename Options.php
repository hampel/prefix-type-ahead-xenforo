<?php

namespace Hampel\PrefixTypeAhead;

/**
 * This add-on's options, read with a fallback to their defaults, so that a value an option cannot
 * hold never reaches the code that uses it.
 */
class Options
{
	/**
	 * The fewest prefixes a chooser must offer to get the filter box; 0 for every chooser.
	 */
	public static function threshold(): int
	{
		return max(0, self::int('hampelPrefixTypeAheadThreshold', 25));
	}

	/**
	 * The most matches by other names a search uses.
	 */
	public static function otherNameResults(): int
	{
		return max(1, self::int('hampelPrefixTypeAheadResults', 20));
	}

	protected static function int(string $optionId, int $default): int
	{
		$value = \XF::options()->offsetExists($optionId) ? \XF::options()->offsetGet($optionId) : null;

		return is_numeric($value) ? (int) $value : $default;
	}
}
