<?php

namespace Hampel\PrefixTypeAhead\Search;

use XF\Entity\AbstractPrefix;
use XF\Entity\User;

/**
 * Asks other add-ons for prefixes they know by other names, through the hampel_prefix_search_terms
 * code event, and keeps only what the visitor may see: prefixes of the right type, among those the
 * chooser offers, that the visitor may use. Titles are not searched here; the browser matches
 * those against the chooser itself.
 */
class OtherNames
{
	const EVENT = 'hampel_prefix_search_terms';

	/**
	 * The prefix entity for each content type the add-on supports. A type whose add-on is not
	 * active is not supported.
	 */
	const PREFIX_ENTITIES = [
		'thread' => ['addOnId' => 'XF', 'entity' => 'XF:ThreadPrefix'],
		'resource' => ['addOnId' => 'XFRM', 'entity' => 'XFRM:ResourcePrefix'],
	];

	/**
	 * The most prefix ids a request may name. A chooser offering more than this is searched by its
	 * first this many; titles are still matched in full by the browser.
	 */
	const MAX_PREFIX_IDS = 5000;

	/**
	 * The shortest query, in characters, that is searched.
	 */
	const MIN_QUERY_LENGTH = 2;

	public static function supports(string $contentType): bool
	{
		$type = self::PREFIX_ENTITIES[$contentType] ?? null;

		return $type !== null && ($type['addOnId'] === 'XF' || \XF::isAddOnActive($type['addOnId']));
	}

	/**
	 * Whether anything listens for this content type, so that a chooser need not ask when nothing
	 * would answer.
	 */
	public static function hasListeners(string $contentType): bool
	{
		if (!self::supports($contentType))
		{
			return false;
		}

		$listeners = \XF::extension()->getListeners(self::EVENT);
		if (!is_array($listeners))
		{
			return false;
		}

		return !empty($listeners[$contentType]) || !empty($listeners['_']);
	}

	/**
	 * @param array<mixed> $prefixIds the prefixes the chooser offers, cleaned here to positive ints
	 *
	 * @return array<int, string> the name that matched, by prefix id, in the order listeners gave
	 */
	public function find(string $contentType, string $query, array $prefixIds, int $limit, ?User $visitor = null): array
	{
		$query = trim($query);
		if (!self::supports($contentType) || mb_strlen($query) < self::MIN_QUERY_LENGTH || $limit < 1)
		{
			return [];
		}

		$prefixIds = $this->cleanIds($prefixIds);
		$words = WordMatch::words($query);
		if (!$prefixIds || !$words)
		{
			return [];
		}

		$matches = $this->fire($contentType, $query, $words, $prefixIds, $limit);

		$offered = array_flip($prefixIds);
		$found = [];
		foreach ($matches AS $prefixId => $name)
		{
			if (!is_int($prefixId) || !isset($offered[$prefixId]) || !is_scalar($name))
			{
				continue;
			}

			$name = trim((string) $name);
			if ($name !== '')
			{
				$found[$prefixId] = $name;
			}

			if (count($found) >= $limit)
			{
				break;
			}
		}

		return $this->usable($contentType, $found, $visitor ?: \XF::visitor());
	}

	/**
	 * Fires the event, with $matches starting empty, and returns what the listeners added.
	 *
	 * @param string[] $words
	 * @param int[] $prefixIds
	 *
	 * @return array<mixed> as the listeners left it, not yet checked
	 */
	protected function fire(string $contentType, string $query, array $words, array $prefixIds, int $limit): array
	{
		$matches = [];
		\XF::fire(self::EVENT, [$contentType, $query, $words, $prefixIds, $limit, &$matches], $contentType);

		return $matches;
	}

	/**
	 * @param array<mixed> $prefixIds
	 *
	 * @return int[] positive and unique, in the order given, at most MAX_PREFIX_IDS
	 */
	protected function cleanIds(array $prefixIds): array
	{
		$clean = [];
		foreach ($prefixIds AS $prefixId)
		{
			if (is_int($prefixId) || (is_string($prefixId) && ctype_digit($prefixId)))
			{
				$prefixId = (int) $prefixId;
				if ($prefixId > 0)
				{
					$clean[$prefixId] = $prefixId;
				}
			}

			if (count($clean) >= self::MAX_PREFIX_IDS)
			{
				break;
			}
		}

		return array_values($clean);
	}

	/**
	 * Keeps the prefixes that exist, are of this type, and the visitor may use. Only the matches
	 * are loaded, never the whole chooser.
	 *
	 * @param array<int, string> $found
	 *
	 * @return array<int, string>
	 */
	protected function usable(string $contentType, array $found, User $visitor): array
	{
		if (!$found)
		{
			return [];
		}

		$prefixes = \XF::em()->findByIds(self::PREFIX_ENTITIES[$contentType]['entity'], array_keys($found));

		$usable = [];
		foreach ($found AS $prefixId => $name)
		{
			$prefix = $prefixes[$prefixId] ?? null;
			if ($prefix instanceof AbstractPrefix && $prefix->isUsableByUser($visitor))
			{
				$usable[$prefixId] = $name;
			}
		}

		return $usable;
	}
}
