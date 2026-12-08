<?php

namespace Hampel\PrefixTypeAhead;

use Hampel\PrefixTypeAhead\Search\OtherNames;
use Hampel\PrefixTypeAhead\Search\WordMatch;
use XF\Template\Templater;

class Listener
{
	/**
	 * Declares this add-on's secrets to Hampel/AdminApi, so that its options can be shown. It has
	 * none: its options are numbers, and it reads no config.php key. This add-on does not
	 * require that one; on a forum without it nothing fires the event.
	 *
	 * @param array<string, array<string, mixed>> $declarations by add-on id
	 * @return void
	 */
	public static function adminApiRedaction(array &$declarations)
	{
		$declarations['Hampel/PrefixTypeAhead'] = [];
	}

	/**
	 * Gives the prefix_input template the type-ahead's settings, as one parameter its template
	 * modifications read: the threshold, the search URL when an add-on listens for this prefix
	 * type, and the matching tables, so the browser folds exactly as WordMatch does.
	 *
	 * @param string $type
	 * @param string $template
	 * @param array<string, mixed> $params
	 * @return void
	 */
	public static function prefixInputPreRender(Templater $templater, &$type, &$template, array &$params)
	{
		$contentType = is_string($params['prefixType'] ?? null) ? $params['prefixType'] : '';

		$params['hampelPrefixTypeAhead'] = [
			'threshold' => Options::threshold(),
			'contentType' => $contentType,
			'searchUrl' => OtherNames::hasListeners($contentType)
				? \XF::app()->router('public')->buildLink('prefix-type-ahead/search')
				: '',
			'fold' => (string) json_encode(WordMatch::FOLD, JSON_UNESCAPED_UNICODE),
			'separators' => (string) json_encode(WordMatch::SEPARATORS, JSON_UNESCAPED_UNICODE),
		];
	}
}
