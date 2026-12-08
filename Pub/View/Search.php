<?php

namespace Hampel\PrefixTypeAhead\Pub\View;

use XF\Mvc\View;

class Search extends View
{
	/**
	 * @return array<string, mixed>
	 */
	public function renderJson()
	{
		return [
			'q' => $this->params['q'] ?? '',
			'matches' => $this->params['matches'] ?? [],
		];
	}
}
