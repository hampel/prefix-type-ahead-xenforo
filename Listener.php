<?php

namespace Hampel\PrefixTypeAhead;

class Listener
{
	/**
	 * Declares this add-on's secrets to Hampel/AdminApi, so that its options can be shown. It has
	 * none: its one option is a number, and it reads no config.php key. This add-on does not
	 * require that one; on a forum without it nothing fires the event.
	 *
	 * @param array<string, array<string, mixed>> $declarations by add-on id
	 * @return void
	 */
	public static function adminApiRedaction(array &$declarations)
	{
		$declarations['Hampel/PrefixTypeAhead'] = [];
	}
}
