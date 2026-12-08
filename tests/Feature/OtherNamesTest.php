<?php

namespace Tests\Feature;

use Hampel\PrefixTypeAhead\Search\OtherNames;
use Hampel\Testing\Concerns\UsesDatabaseTransactions;
use Tests\TestCase;
use XF\Entity\ThreadPrefix;
use XF\Entity\User;

/**
 * The search that asks other add-ons for prefixes by their own names, against real prefixes saved
 * in a transaction that is rolled back.
 */
class OtherNamesTest extends TestCase
{
	use UsesDatabaseTransactions;

	/** @var list<array{string, string, array<mixed>, array<mixed>, int}> what each listener call received */
	protected $calls = [];

	protected function setUp(): void
	{
		parent::setUp();

		$this->calls = [];
	}

	/**
	 * Registers a listener that records its arguments and answers with $answer.
	 *
	 * @param array<mixed> $answer added to $matches as given
	 */
	protected function listen(array $answer, string $hint = 'thread'): void
	{
		\XF::extension()->addListener(
			OtherNames::EVENT,
			function (string $contentType, string $query, array $words, array $prefixIds, int $limit, array &$matches) use ($answer)
			{
				$this->calls[] = [$contentType, $query, $words, $prefixIds, $limit];
				foreach ($answer AS $key => $name)
				{
					$matches[$key] ??= $name;
				}
			},
			$hint
		);
	}

	/**
	 * @param int[] $userGroupIds who may use it; -1 for everyone
	 */
	protected function prefix(array $userGroupIds = [-1]): int
	{
		/** @var ThreadPrefix $prefix */
		$prefix = \XF::em()->create('XF:ThreadPrefix');
		$prefix->allowed_user_group_ids = $userGroupIds;
		$prefix->save();

		$prefixId = $prefix->prefix_id;
		$this->assertIsInt($prefixId);

		return $prefixId;
	}

	protected function guest(): User
	{
		/** @var User $user */
		$user = \XF::em()->create('XF:User');
		$user->user_group_id = User::GROUP_GUEST;

		return $user;
	}

	public function test_it_fires_the_event_with_the_contract_arguments(): void
	{
		$a = $this->prefix();
		$this->listen([]);

		(new OtherNames())->find('thread', "  Old  NAME ", [$a, (string) $a, '0', 'x', -3], 7, $this->guest());

		$this->assertSame([['thread', 'Old  NAME', ['old', 'name'], [$a], 7]], $this->calls);
	}

	public function test_it_keeps_names_for_offered_usable_prefixes_only(): void
	{
		$offered = $this->prefix();
		$notOffered = $this->prefix();
		$membersOnly = $this->prefix([User::GROUP_REG]);
		$missing = $notOffered + 1000;

		$this->listen([
			$offered => ' Former Name ',
			$notOffered => 'Not offered',
			$membersOnly => 'Members only',
			$missing => 'Does not exist',
		]);

		$found = (new OtherNames())->find('thread', 'name', [$offered, $membersOnly, $missing], 20, $this->guest());

		$this->assertSame([$offered => 'Former Name'], $found);
	}

	public function test_it_drops_blank_names_and_keys_that_are_not_ids(): void
	{
		$a = $this->prefix();
		$b = $this->prefix();

		$this->listen([$a => '   ', 'abc' => 'Not an id', $b => 'Kept']);

		$found = (new OtherNames())->find('thread', 'kept', [$a, $b], 20, $this->guest());

		$this->assertSame([$b => 'Kept'], $found);
	}

	public function test_it_uses_no_more_than_the_limit(): void
	{
		$ids = [$this->prefix(), $this->prefix(), $this->prefix()];
		$this->listen(array_fill_keys($ids, 'Name'));

		$found = (new OtherNames())->find('thread', 'name', $ids, 2, $this->guest());

		$this->assertSame(array_slice($ids, 0, 2), array_keys($found));
	}

	public function test_a_query_shorter_than_two_characters_asks_nobody(): void
	{
		$a = $this->prefix();
		$this->listen([$a => 'A']);

		$this->assertSame([], (new OtherNames())->find('thread', ' a ', [$a], 20, $this->guest()));
		$this->assertSame([], $this->calls);
	}

	public function test_an_unsupported_content_type_asks_nobody(): void
	{
		$a = $this->prefix();
		$this->listen([$a => 'A'], 'media');

		$this->assertSame([], (new OtherNames())->find('media', 'name', [$a], 20, $this->guest()));
		$this->assertSame([], $this->calls);
	}

	public function test_a_listener_for_another_type_is_not_asked(): void
	{
		$a = $this->prefix();
		$this->listen([$a => 'A'], 'resource');

		$this->assertSame([], (new OtherNames())->find('thread', 'name', [$a], 20, $this->guest()));
		$this->assertSame([], $this->calls);
	}

	public function test_has_listeners_follows_the_hint(): void
	{
		$this->assertFalse(OtherNames::hasListeners('thread'));

		$this->listen([], 'resource');
		$this->assertFalse(OtherNames::hasListeners('thread'));

		$this->listen([], 'thread');
		$this->assertTrue(OtherNames::hasListeners('thread'));
		$this->assertFalse(OtherNames::hasListeners('media'), 'an unsupported type never asks');
	}

	public function test_a_listener_with_no_hint_counts_for_every_type(): void
	{
		$this->listen([], '_');

		$this->assertTrue(OtherNames::hasListeners('thread'));
	}
}
