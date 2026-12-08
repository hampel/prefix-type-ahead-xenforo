<?php

namespace Hampel\PrefixTypeAhead\Pub\Controller;

use Hampel\PrefixTypeAhead\Options;
use Hampel\PrefixTypeAhead\Search\OtherNames;
use XF\Pub\Controller\AbstractController;

/**
 * The prefix chooser's request for prefixes another add-on knows by other names. Titles are
 * matched in the browser; this answers only for names the page does not hold.
 */
class PrefixTypeAheadController extends AbstractController
{
	/**
	 * @return \XF\Mvc\Reply\AbstractReply
	 */
	public function actionSearch()
	{
		$this->assertPostOnly();

		$input = $this->filter([
			'content_type' => 'str',
			'q' => 'str',
			'prefix_ids' => 'array-uint',
		]);

		$found = (new OtherNames())->find(
			$input['content_type'],
			$input['q'],
			$input['prefix_ids'],
			Options::otherNameResults()
		);

		$matches = [];
		foreach ($found AS $prefixId => $name)
		{
			$matches[] = ['id' => $prefixId, 'name' => $name];
		}

		return $this->view('Hampel\PrefixTypeAhead:Search', '', [
			'q' => trim($input['q']),
			'matches' => $matches,
		]);
	}
}
