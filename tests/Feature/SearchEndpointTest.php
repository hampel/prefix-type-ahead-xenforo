<?php

namespace Tests\Feature;

use Hampel\PrefixTypeAhead\Listener;
use Hampel\PrefixTypeAhead\Search\OtherNames;
use Hampel\PrefixTypeAhead\Search\WordMatch;
use Hampel\Testing\Concerns\UsesDatabaseTransactions;
use Tests\TestCase;
use XF\Entity\ThreadPrefix;
use XF\Mvc\Reply\Error;
use XF\Mvc\Reply\View;

/**
 * The chooser's request for other names, through the route, and the settings the chooser is given.
 */
class SearchEndpointTest extends TestCase
{
	use UsesDatabaseTransactions;

	protected function prefix(): int
	{
		/** @var ThreadPrefix $prefix */
		$prefix = \XF::em()->create('XF:ThreadPrefix');
		$prefix->allowed_user_group_ids = [-1];
		$prefix->save();

		$prefixId = $prefix->prefix_id;
		$this->assertIsInt($prefixId);

		return $prefixId;
	}

	public function test_it_answers_with_id_and_name_pairs(): void
	{
		$a = $this->prefix();
		\XF::extension()->addListener(
			OtherNames::EVENT,
			function (string $contentType, string $query, array $words, array $prefixIds, int $limit, array &$matches) use ($a)
			{
				$matches[$a] ??= 'Former Name';
			},
			'thread'
		);
		$this->actingAsGuest(['general' => ['view' => true]]);

		$reply = $this->dispatch('prefix-type-ahead/search', 'public', [
			'content_type' => 'thread',
			'q' => ' former ',
			'prefix_ids' => [$a],
		], [], 'POST');

		$this->assertInstanceOf(View::class, $reply, $reply instanceof Error ? implode('; ', array_map('strval', $reply->getErrors())) : '');
		$this->assertSame('Hampel\PrefixTypeAhead:Search', $reply->getViewClass());
		$this->assertSame('former', $reply->getParam('q'));
		$this->assertSame([['id' => $a, 'name' => 'Former Name']], $reply->getParam('matches'));
	}

	public function test_it_refuses_a_get(): void
	{
		$this->actingAsGuest(['general' => ['view' => true]]);

		$reply = $this->dispatch('prefix-type-ahead/search', 'public', ['content_type' => 'thread', 'q' => 'ab']);

		$this->assertInstanceOf(Error::class, $reply);
		$this->assertSame(405, $reply->getResponseCode());
	}

	public function test_it_refuses_a_post_without_a_csrf_token(): void
	{
		$this->actingAsGuest(['general' => ['view' => true]]);

		$reply = $this->dispatchWithoutCsrfToken('prefix-type-ahead/search', 'public', [
			'content_type' => 'thread',
			'q' => 'ab',
		]);

		$this->assertInstanceOf(Error::class, $reply);
		$this->assertSame(400, $reply->getResponseCode());
	}

	/**
	 * @return array<mixed>
	 */
	protected function chooserSettings(string $prefixType): array
	{
		$params = ['prefixType' => $prefixType];
		$type = 'public';
		$template = 'prefix_input';
		Listener::prefixInputPreRender(\XF::app()->templater(), $type, $template, $params);

		$this->assertIsArray($params['hampelPrefixTypeAhead']);

		return $params['hampelPrefixTypeAhead'];
	}

	public function test_the_chooser_gets_no_search_url_when_nothing_listens(): void
	{
		$this->setOption('hampelPrefixTypeAheadThreshold', 40);

		$settings = $this->chooserSettings('thread');

		$this->assertSame(40, $settings['threshold']);
		$this->assertSame('thread', $settings['contentType']);
		$this->assertSame('', $settings['searchUrl']);
	}

	public function test_the_chooser_gets_a_search_url_when_an_add_on_listens(): void
	{
		\XF::extension()->addListener(OtherNames::EVENT, function () {}, 'thread');

		$url = $this->chooserSettings('thread')['searchUrl'];
		$this->assertIsString($url);
		$this->assertStringContainsString('prefix-type-ahead/search', $url);
		$this->assertSame('', $this->chooserSettings('resource')['searchUrl'], 'a listener for threads only');
	}

	public function test_the_chooser_gets_wordmatchs_tables(): void
	{
		$settings = $this->chooserSettings('thread');

		$this->assertIsString($settings['fold']);
		$this->assertIsString($settings['separators']);
		$this->assertSame(WordMatch::FOLD, json_decode($settings['fold'], true));
		$this->assertSame(WordMatch::SEPARATORS, json_decode($settings['separators'], true));
	}
}
