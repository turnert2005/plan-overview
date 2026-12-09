---
name: close-out
description: "Scott's close-out check, run only when he types /close-out. It answers whether the session is green to close: nothing from it is lost or left hanging when he closes it, and nothing waits on him that he must do first."
disable-model-invocation: true
---

# Close out this session

Work through Observe, Orient, Decide and Act.

"Green to close" means nothing from this session is lost or left hanging when Scott closes it, and nothing waits on him that he must do before he closes it.
Each item below is done, or it is written down where a later session will find it.
Fix what you can fix now, and then answer.

1. Commits: every change this session made is committed by path, with `git commit -m "<message>" -- <paths>`, once the commit guard that memory names passes, and nothing of this session sits only in the working tree or the scratchpad.
2. Records: the plan in `docs/plans/` (its Tasks, Decisions and Progress notes), the README version rows and every memory this session touched or should touch are current.
3. Sandbox: every item a live check changed in the sandbox is set back, or the plan says it was left in place and why.
4. Plans: /complete-plan has run on every plan this session finished.
5. Promises: everything the session said it would do, and everything Scott asked for, is done or recorded with an owner.
6. Findings: every problem the session found and did not fix is in the plan or memory, not only in the chat, and a finding for the toolkit sessions has gone to them by message.
7. Rulings: every decision Scott made in the chat is written where it binds, such as the plan's Decisions table, its Hard rules or memory.
8. Waiting on Scott: every push, publish, tag, sandbox write or decision that needs his word is listed with its command or link, and `git log --oneline --branches --not --remotes` shows which commits wait for a push. Each one is sorted as before close or later, under the test below, and no item is before close.
9. Audit: run the check-yourself skill now, after the commits of item 1. Skip it only if it already ran after this session's last commit and last outward step, and say so in one sentence.

## Before close or later

An item that waits on Scott is before close when any of these is true:

- It is a push or a publish of this session's work, even when another session might do it, because no record holds it for him.
- This session must act after his word, such as running the approved step, reading it back or reporting what it did.
- No Task row or Progress note in the plan names him and says what he decides, so nothing would put it in front of him again.

Every other item that waits on him is later, and the answer says where each one lives.
Writing a before-close item down does not make it later, because it is lost or late if he closes the session first.

## Limits

- Only this session's work counts.
- Other plan-overview sessions share this checkout, so check `git status` and ListAgents first, name their files and commits as theirs, and leave them alone.
- A commit, a plan edit and a memory save run now.
- A push, a tag, a publish of the dev copy or the public listing and a live check that writes to the sandbox each wait on Scott's word in the chat, because the repository and the listing are public.
- A push sends only the commits Scott named, and the question says so when another session's unpushed commits sit in the same range.
- Never push a branch that memory holds back, and never use `git push --all` or `--mirror`.
- This work messages no person, and work for another project goes to its session by message or to Scott as a prompt to paste there, never into its repository.

## Answer

Put GREEN or NOT GREEN on the first line.
GREEN needs items 1 to 9 met with no item before close.
One item before close makes the answer NOT GREEN.
Next, list each item before close with its command or link, and ask Scott for each one with AskUserQuestion.
Then give one row for each item above, with what you did about it or where it now lives.
